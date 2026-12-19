import { mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMember } from './model/authz';

export const softDelete = mutation({
  args: { workspaceId: v.id('workspaces'), billId: v.id('bills'), expectedVersion: v.number() },
  returns: v.null(),
  handler: async (ctx, { workspaceId, billId, expectedVersion }) => {
    const actor = await requireMember(ctx, workspaceId, 'owner');
    const bill = await ctx.db.get('bills', billId);
    if (!bill || bill.workspaceId !== workspaceId) throw new Error('Bill not found.');
    if (bill.status === 'DELETED') return null;
    if (bill.version !== expectedVersion) throw new Error('This bill changed. Refresh it before deleting.');
    const records = await ctx.db.query('priceRecords').withIndex('by_workspace_and_bill', q => q.eq('workspaceId', workspaceId).eq('sourceBillId', billId)).filter(q=>q.eq(q.field('status'),'ACTIVE')).take(101);
    if (records.length > 100) throw new Error('This bill has too many lines for this operation.');
    const now = Date.now();
    await ctx.db.patch('bills', billId, { status: 'DELETED', deletedAt: now, updatedAt: now, version: bill.version + 1 });
    for (const record of records) {
      await ctx.db.patch('priceRecords', record._id, { sourceStatus: 'DELETED', updatedAt: now });
    }
    await ctx.db.insert('audit', { workspaceId, actor: actor.identity, action: 'DELETE_BILL_RETAIN_PRICES', entity: billId, at: now });
    return null;
  },
});

import { query } from './_generated/server';
import schema from './schema';
export const listRecent = query({ args: { workspaceId: v.id('workspaces') }, returns: v.array(schema.doc('bills').extend({ distributorName: v.string() })), handler: async (ctx, {workspaceId}) => {
 await requireMember(ctx, workspaceId);
 const bills = await ctx.db.query('bills').withIndex('by_workspace_and_status_and_date', q => q.eq('workspaceId', workspaceId).eq('status', 'ACTIVE')).order('desc').take(100);
 const suppliers = new Map(await Promise.all([...new Set(bills.map(bill => bill.distributorId))].map(async id => {
  const supplier = await ctx.db.get('distributors', id);
  return [id, supplier?.workspaceId === workspaceId ? supplier.name : 'Distributor unavailable'] as const;
 })));
 return bills.map(bill => ({ ...bill, distributorName: suppliers.get(bill.distributorId) ?? 'Distributor unavailable' }));
}});

import { calculatePrice } from '../src/domain/pricing';
export const detail = query({
 args: { workspaceId: v.id('workspaces'), billId: v.id('bills') },
 returns: v.object({ bill: schema.doc('bills'), distributorName: v.string(), lines: v.array(v.object({ line: schema.doc('billLines'), itemName: v.string() })) }),
 handler: async (ctx, {workspaceId,billId}) => {
  await requireMember(ctx, workspaceId);
  const bill=await ctx.db.get(billId);
  if(!bill || bill.workspaceId!==workspaceId || bill.status!=='ACTIVE') throw new Error('Bill not found.');
  const lines=await ctx.db.query('billLines').withIndex('by_workspace_and_bill',q=>q.eq('workspaceId',workspaceId).eq('billId',billId)).filter(q=>q.eq(q.field('status'),'ACTIVE')).take(101);
  if(lines.length>100)throw new Error('Too many bill lines.');
  const supplier=await ctx.db.get(bill.distributorId);
  return {bill,distributorName:supplier?.name??'Distributor',lines:await Promise.all(lines.map(async line=>({line,itemName:(await ctx.db.get(line.itemId))?.name??'Item'})))};
 }
});
export const update = mutation({
 args: { workspaceId:v.id('workspaces'),billId:v.id('bills'),expectedVersion:v.number(),distributorId:v.id('distributors'),billDate:v.string(),billNumber:v.string(),lines:v.array(v.object({itemId:v.id('items'),packageType:v.string(),packageContent:v.string(),packageCount:v.string(),mode:v.union(v.literal('LINE_TOTAL'),v.literal('PER_PACKAGE'),v.literal('PER_BASE_UNIT')),price:v.string(),discount:v.string()})) },
 returns:v.null(),
 handler:async(ctx,a)=>{
  const actor=await requireMember(ctx,a.workspaceId,'write');
  const bill=await ctx.db.get(a.billId);
  if(!bill||bill.workspaceId!==a.workspaceId||bill.status!=='ACTIVE')throw new Error('Bill not found.');
  if(bill.version!==a.expectedVersion)throw new Error('This bill changed. Reopen it before saving.');
  const supplier=await ctx.db.get(a.distributorId);
  if(!supplier||supplier.workspaceId!==a.workspaceId||(a.distributorId!==bill.distributorId&&!supplier.active))throw new Error('Select an active distributor.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(a.billDate)||Number.isNaN(Date.parse(a.billDate))||a.lines.length<1||a.lines.length>100)throw new Error('Enter a valid date and between 1 and 100 items.');
  const prepared=await Promise.all(a.lines.map(async line=>{
   const item=await ctx.db.get(line.itemId);
   if(!item||item.workspaceId!==a.workspaceId||item.baseUnit.startsWith('UNKNOWN'))throw new Error('Select an item with known package contents.');
   return {line,item,calc:calculatePrice(line)};
  }));
  const totalPaise=prepared.reduce((sum,p)=>sum+p.calc.netPaise,0);
  if(!Number.isSafeInteger(totalPaise))throw new Error('Total is too large.');
  const records=await ctx.db.query('priceRecords').withIndex('by_workspace_and_bill',q=>q.eq('workspaceId',a.workspaceId).eq('sourceBillId',a.billId)).filter(q=>q.eq(q.field('status'),'ACTIVE')).take(101);
  const oldLines=await ctx.db.query('billLines').withIndex('by_workspace_and_bill',q=>q.eq('workspaceId',a.workspaceId).eq('billId',a.billId)).filter(q=>q.eq(q.field('status'),'ACTIVE')).take(101);
  if(records.length>100||oldLines.length>100)throw new Error('Too many bill lines.');
  const now=Date.now();
  for(const r of records){await ctx.db.patch(r._id,{status:'VOIDED',version:r.version+1,updatedAt:now});await ctx.db.insert('revisions',{workspaceId:a.workspaceId,priceRecordId:r._id,action:'BILL_EDIT_VOID',before:JSON.stringify(r),actor:actor.identity,at:now});}
  for(const l of oldLines)await ctx.db.patch(l._id,{status:'VOIDED'});
  for(const {line:l,item,calc} of prepared){
   const lineId=await ctx.db.insert('billLines',{...l,workspaceId:a.workspaceId,billId:a.billId,lineKey:crypto.randomUUID(),quantity:calc.quantity,netPaise:calc.netPaise,unitRate:calc.unitRate,status:'ACTIVE'});
   const id=await ctx.db.insert('priceRecords',{itemId:l.itemId,packageType:l.packageType,packageContent:l.packageContent,packageCount:l.packageCount,mode:l.mode,price:l.price,workspaceId:a.workspaceId,kind:'PURCHASE',itemName:item.name,distributorId:a.distributorId,distributorName:supplier.name,eventDate:a.billDate,baseUnit:item.baseUnit,quantity:calc.quantity,netPaise:calc.netPaise,unitRate:calc.unitRate,sourceBillId:a.billId,sourceLineId:lineId,sourceStatus:'ACTIVE',status:'ACTIVE',version:1,createdAt:now,updatedAt:now,createdBy:actor.identity});
   await ctx.db.insert('revisions',{workspaceId:a.workspaceId,priceRecordId:id,action:'BILL_EDIT_CREATE',actor:actor.identity,at:now});
  }
  await ctx.db.patch(a.billId,{distributorId:a.distributorId,billDate:a.billDate,billNumber:a.billNumber.trim(),totalPaise,version:bill.version+1,updatedAt:now});
  await ctx.db.insert('audit',{workspaceId:a.workspaceId,actor:actor.identity,action:'EDIT_BILL',entity:a.billId,at:now});
  return null;
 }
});

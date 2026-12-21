import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Doc, Id } from '../../convex/_generated/dataModel';
import { calculatePrice } from '../domain/pricing';
import { SearchChoice } from './SearchChoice';
import { LatestRate } from './LatestRate';

const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(n/100);
type Line=Pick<Doc<'billLines'>,'itemId'|'packageType'|'packageContent'|'packageCount'|'mode'|'price'|'discount'> & {key:string;itemName:string};
export function SavedBill({workspaceId,billId,editing,onClose}:{workspaceId:Id<'workspaces'>;billId:Id<'bills'>;editing:boolean;onClose:()=>void}){
 const detail=useQuery(api.bills.detail,{workspaceId,billId});
 const catalog=useQuery(api.catalog.list,{workspaceId});
 if(!detail||!catalog)return <main className="page">Loading bill…</main>;
 return <BillEditor key={`${billId}:${detail.bill.version}:${editing}`} {...{workspaceId,detail,catalog,editing,onClose}}/>;
}
function BillEditor({workspaceId,detail,catalog,editing,onClose}:{workspaceId:Id<'workspaces'>;detail:{bill:Doc<'bills'>;distributorName:string;lines:{line:Doc<'billLines'>;itemName:string}[]};catalog:{items:Doc<'items'>[];distributors:Doc<'distributors'>[]};editing:boolean;onClose:()=>void}){
 const update=useMutation(api.bills.update);
 const [date,setDate]=useState(detail.bill.billDate),[number,setNumber]=useState(detail.bill.billNumber),[supplier,setSupplier]=useState<string>(detail.bill.distributorId);
 const [lines,setLines]=useState<Line[]>(()=>detail.lines.map(({line,itemName})=>({...line,key:line._id,itemName})));
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[add,setAdd]=useState('');
 const patch=(key:string,data:Partial<Line>)=>setLines(rows=>rows.map(row=>row.key===key?{...row,...data}:row));
 let total:number|null=0;try{total=lines.reduce((sum,line)=>sum+calculatePrice(line).netPaise,0)}catch{total=null}
 return <main className="page"><button type="button" className="quiet-button" disabled={busy} onClick={onClose}>Back to bills</button><h1>{editing?'Edit bill':'View bill'}</h1>{error&&<p className="error" role="alert">{error}</p>}<form onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);setError('');try{await update({workspaceId,billId:detail.bill._id,expectedVersion:detail.bill.version,distributorId:supplier as Id<'distributors'>,billDate:date,billNumber:number,lines:lines.map(({itemId,packageType,packageContent,packageCount,mode,price,discount})=>({itemId,packageType,packageContent,packageCount,mode,price,discount}))});onClose()}catch(e){setError(e instanceof Error?e.message:'Could not update bill.')}finally{setBusy(false)}}}>
 {editing?<><SearchChoice label="Distributor" placeholder="Search distributor…" value={supplier} onChange={setSupplier} options={catalog.distributors.map(d=>({value:d._id,label:d.name}))}/><label>Date<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label><label>Bill number<input value={number} onChange={e=>setNumber(e.target.value)}/></label></>:<p>{detail.distributorName} · {date}{number?` · ${number}`:''}</p>}
 {lines.map(line=><article className="form-card" key={line.key}><strong>{line.itemName}</strong>{editing?<><LatestRate workspaceId={workspaceId} itemId={line.itemId}/><div className="grid"><label>Quantity ({line.packageType.toLowerCase()})<input type="text" inputMode="decimal" value={line.packageCount} onChange={e=>patch(line.key,{packageCount:e.target.value})}/></label><label>{line.mode==='LINE_TOTAL'?'Total price':line.mode==='PER_PACKAGE'?'Price per package':'Price per base unit'} (₹)<input type="text" inputMode="decimal" value={line.price} onChange={e=>patch(line.key,{price:e.target.value})}/></label></div>{line.discount!=='0'&&<label>Discount (₹)<input type="text" inputMode="decimal" value={line.discount} onChange={e=>patch(line.key,{discount:e.target.value})}/></label>}<button type="button" className="text-button" disabled={busy} onClick={()=>setLines(rows=>rows.filter(l=>l.key!==line.key))}>Remove {line.itemName}</button></>:<span>{line.packageCount} {line.packageType.toLowerCase()} · {money(calculatePrice(line).netPaise)}</span>}</article>)}
 {editing&&<SearchChoice label="Add item" placeholder="Search another item…" value={add} onChange={value=>{setAdd('');const item=catalog.items.find(i=>i._id===value);if(item)setLines(rows=>[...rows,{key:crypto.randomUUID(),itemId:item._id,itemName:item.name,packageType:item.packageType,packageContent:item.packageContent,packageCount:'',price:'',discount:'0',mode:'LINE_TOTAL'}])}} options={catalog.items.filter(i=>i.active&&!i.baseUnit.startsWith('UNKNOWN')).map(i=>({value:i._id,label:i.name}))}/>}
 <div className="summary"><span>Bill total</span><strong>{total===null?'Enter quantity and price':money(total)}</strong></div>{editing&&<button className="primary" disabled={busy||!lines.length||total===null}>{busy?'Saving…':'Save bill changes'}</button>}
 </form></main>;
}

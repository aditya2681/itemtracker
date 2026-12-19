import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SearchChoice } from '../../src/components/SearchChoice';
import { useKeyboardViewport } from '../../src/hooks/useKeyboardViewport';
import '../../src/style.css';

const options = Array.from({length: 40}, (_, i) => ({value: String(i), label: `Item ${String(i + 1).padStart(2, '0')}`, detail: '50 KG / bag'}));
function Fixture() {
 useKeyboardViewport();
 const [value, setValue] = useState('');
 const quantity = useRef<HTMLInputElement>(null);
 return <main className="page"><div style={{height: 350}}/><SearchChoice label="Item" placeholder="Search item…" options={options} value={value} onChange={setValue} onSelected={()=>quantity.current?.focus()}/>{value&&<label>Quantity<input ref={quantity} inputMode="decimal"/></label>}<output data-testid="selection">{value}</output><div style={{height: 800}}/><div className="sticky-save"><button>Save purchase</button></div><nav aria-label="Main navigation"><button>Home</button></nav></main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);

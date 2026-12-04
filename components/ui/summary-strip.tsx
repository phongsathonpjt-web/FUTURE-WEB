import {Card,CardContent} from './card'
export function SummaryStrip({items}:{items:[string,string|number][]}){
  return <div className="summary-strip">{items.map(([label,value])=><Card key={label}><CardContent><span>{label}</span><strong>{value}</strong></CardContent></Card>)}</div>
}

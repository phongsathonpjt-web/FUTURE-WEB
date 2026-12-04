'use client'
import {useEffect,useRef,type ReactNode} from 'react'

export function LedgerTable({children}:{children:ReactNode}){
  const ref=useRef<HTMLTableElement>(null)
  useEffect(()=>{
    const table=ref.current
    if(!table)return
    const headings=Array.from(table.tHead?.rows[0]?.cells??[],cell=>cell.textContent??'')
    for(const body of table.tBodies){
      for(const row of body.rows){
        for(const cell of row.cells){
          if(cell.colSpan===1)cell.dataset.label=headings[cell.cellIndex]??''
        }
      }
    }
    table.dataset.cards='ready'
  },[children])
  return <table ref={ref} className="ledger">{children}</table>
}

import { FinancePage } from '../finance-page'
export default function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 return <FinancePage menu="loans" query={searchParams}/>
}

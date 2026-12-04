import {BillingDocument} from '../../Document'
export default async function Page({params,searchParams}:{params:Promise<{id:string}>,searchParams:Promise<{doc?:string}>}){
 return <BillingDocument kind="receipt" id={Number((await params).id)} doc={(await searchParams).doc}/>
}

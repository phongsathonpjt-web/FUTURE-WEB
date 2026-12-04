import type {ReactNode} from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {Button} from '@/components/ui/button'
import {PrintButton} from '@/app/(operations)/payments/PrintButton'

type Profile={name?:string,address?:string,phone?:string,logo?:string}
export function DocumentSheet({profile,title,number,day,back,backLabel,tools,signatures,children}:{
  profile:Profile,title:string,number:string,day:string,back:string,backLabel:string,tools?:ReactNode,signatures:string[],children:ReactNode
}){
  return <main className="paper-preview"><style>{'@page {size:A5 portrait;margin:9mm}'}</style>
    <nav className="paper-tools" aria-label="จัดการเอกสาร"><Button asChild variant="outline"><Link href={back}>{backLabel}</Link></Button><PrintButton/>{tools}</nav>
    <article className="paper"><header>
      <div>{profile.logo?.startsWith('data:image/')&&<Image unoptimized src={profile.logo} width={56} height={56} alt="โลโก้โรงเรียน"/>}<h2>{profile.name||'FUTURE'}</h2><p>{profile.address}</p>{profile.phone&&<p>โทร. {profile.phone}</p>}</div>
      <div className="document-title"><h1>{title}</h1><b>{number}</b><p>{day}</p></div>
    </header><div className="paper-body">{children}</div><footer>{signatures.map(text=><div key={text}><span/>{text}</div>)}</footer></article></main>
}

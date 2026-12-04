'use client'
import {useState} from 'react'
import {Eye,EyeOff} from 'lucide-react'
import {Input} from '@/components/ui/input'
import {Button} from '@/components/ui/button'

export function PasswordField(){
  const [visible,setVisible]=useState(false)
  return <div><label htmlFor="login-password">รหัสผ่าน *</label><div className="password-field"><Input id="login-password" name="password" type={visible?'text':'password'} placeholder="••••••••" autoComplete="current-password" required/><Button type="button" variant="ghost" size="icon" aria-label={visible?'ซ่อนรหัสผ่าน':'แสดงรหัสผ่าน'} aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?<EyeOff/>:<Eye/>}</Button></div></div>
}

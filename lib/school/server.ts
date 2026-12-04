import {getDb} from '@/lib/db'
import {initSchool} from './billing'

export function schoolDb(){
  const db=getDb()
  initSchool(db)
  return db
}

import {extraLevels,EXTRA_WORKSHEETS,extraItem} from './inventory-extra.ts';
export const WORKSHEET_SUBJECTS=['คณิตศาสตร์','ภาษาอังกฤษ','ภาษาไทย','วิทยาศาสตร์'] as const;
export type WorksheetSubject=typeof WORKSHEET_SUBJECTS[number];
export const WORKSHEET_LEVELS:Record<WorksheetSubject,string[]>={คณิตศาสตร์:['A','B','C','D',...Array.from({length:9},(_,i)=>String(i+1)),...Array.from({length:6},(_,i)=>'F'+(i+1)),...extraLevels('คณิตศาสตร์')],ภาษาอังกฤษ:Array.from({length:13},(_,i)=>String.fromCharCode(65+i)),ภาษาไทย:['ก','ข','ค','ง','จ','ฉ','ช','ซ','๑','๒','๓','๔','๕','๖'],วิทยาศาสตร์:extraLevels('วิทยาศาสตร์')};
export const WORKSHEET_SETS=Array.from({length:20},(_,i)=>1+i*10);
export const worksheetSets=(subject:WorksheetSubject,level:string)=>EXTRA_WORKSHEETS.some(r=>r.subject===subject&&r.level===level)?EXTRA_WORKSHEETS.filter(r=>r.subject===subject&&r.level===level).map(r=>r.set_code):subject==='คณิตศาสตร์'&&/^F[1-6]$/.test(level)?Array.from({length:20},(_,i)=>i+1):WORKSHEET_SETS;
export const worksheetCode=(subject:WorksheetSubject,level:string,set:number)=>extraItem(subject,level,set)?.code||(subject==='คณิตศาสตร์'&&/^F[1-6]$/.test(level)?`${level}-${set}`:`${level}/${set}`);
export const defaultWorksheetOpening=(subject:WorksheetSubject,level:string)=>EXTRA_WORKSHEETS.some(r=>r.subject===subject&&r.level===level)?EXTRA_WORKSHEETS.find(r=>r.subject===subject&&r.level===level)!.opening_quantity:subject==='คณิตศาสตร์'&&['7','8','9'].includes(level)||subject==='ภาษาอังกฤษ'&&['K','L','M'].includes(level)||subject==='ภาษาไทย'&&['๓','๔','๕','๖'].includes(level)?3:5;
export const worksheetCatalog=()=>WORKSHEET_SUBJECTS.flatMap(subject=>WORKSHEET_LEVELS[subject].flatMap(level=>worksheetSets(subject,level).map(set_code=>({subject,level,set_code,quantity:defaultWorksheetOpening(subject,level)}))));
/** Uppercase code letters and discard unattached Thai marks before a Latin/numeric code. Preserve Thai words, numbers and punctuation. Used by report inputs, draft saves and stock projection. */
export const normalizeLearningResult=(value:string)=>value.replace(/[a-z]/g,c=>c.toUpperCase()).replace(/^(\s*)[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]+(?=\s*[A-Z0-9])/u,'$1');
const latinDigits=(v:string)=>v.replace(/[๐-๙]/g,c=>String('๐๑๒๓๔๕๖๗๘๙'.indexOf(c)));
const clean=(v:string)=>normalizeLearningResult(String(v||'')).trim().replace(/\s+/g,'').replace(/[–—−]/g,'-').toUpperCase();
const thaiLevel=(v:string)=>/^[1-6]$/.test(v)?'๐๑๒๓๔๕๖๗๘๙'[Number(v)]:v;
const rangePatterns=Object.fromEntries(WORKSHEET_SUBJECTS.map(subject=>[subject,WORKSHEET_LEVELS[subject].map(level=>{
 const escaped=subject==='ภาษาไทย'&&/^[๑-๖]$/.test(level)?'['+level+latinDigits(level)+']':level.split('.').join(String.fromCharCode(92)+'.'),prefix=(subject==='ภาษาไทย'||subject==='คณิตศาสตร์'&&/^[0-9]+$/.test(level)?'L?':'')+escaped;
 return {level,pattern:new RegExp('^'+prefix+'[-/]?([0-9๐-๙]+)-(?:'+prefix+'[-/]?)?([0-9๐-๙]+)$')};
})]));
export function writtenRange(subject:WorksheetSubject,value:string){
 const text=clean(value);if(EXTRA_WORKSHEETS.some(r=>r.subject===subject&&(clean(r.code)===text||clean(r.title)===text)))return null;
 for(const {level,pattern}of rangePatterns[subject]){const m=pattern.exec(text);if(!m)continue;const start=Number(latinDigits(m[1])),end=Number(latinDigits(m[2])),sets=worksheetSets(subject,level);return{level,start,end,valid:sets.includes(start)&&sets.includes(end)&&start<=end};}
 return null;
}

export function parseWorksheetEndpoint(subject:WorksheetSubject,value:string,fallbackLevel?:string):{level:string;set_code:number}|null{
 const direct=clean(latinDigits(value)).replace(/^ม\.?(?=[1-3])/,'M').replace(/บท(?:ที่)?/g,'-').replace(/--+/g,'-');
 const codeMatch=EXTRA_WORKSHEETS.find(r=>r.subject===subject&&(clean(r.code)===direct||fallbackLevel&&clean(r.code)===clean(fallbackLevel+'-'+direct)));const titles=EXTRA_WORKSHEETS.filter(r=>r.subject===subject&&clean(r.title)===clean(value));const named=codeMatch||(titles.length===1?titles[0]:undefined);if(named)return {level:named.level,set_code:named.set_code};
 const text=clean(value),s=subject==='คณิตศาสตร์'?text.replace(/^L(?=(?:10|[1-9])[-/])/,''):text,range=writtenRange(subject,text);let m:RegExpExecArray|null=null,level='',set='';
 if(range)return range.valid?{level:range.level,set_code:range.end}:null;
 if(subject==='คณิตศาสตร์'){
  if((m=/^(F[1-6])[-/]([0-9๐-๙]+)$/.exec(s))||(m=/^([A-D])[-/]?([0-9๐-๙]+)$/.exec(s))||(m=/^(10|[1-9])[-/]([0-9๐-๙]+)$/.exec(s))){level=m[1];set=m[2];}
 }else if(subject==='ภาษาอังกฤษ'){if((m=/^([A-M])[-/]?([0-9๐-๙]+)$/.exec(s))){level=m[1];set=m[2];}}
 else if(subject==='ภาษาไทย'&&((m=/^L?([กขคงจฉชซ๑๒๓๔๕๖1-6])[-/]([0-9๐-๙]+)$/.exec(s))||(m=/^([กขคงจฉชซ])([0-9๐-๙]+)$/.exec(s)))){level=thaiLevel(m[1]);set=m[2];}
 if(!level&&/^[0-9๐-๙]+$/.test(s)&&fallbackLevel){level=subject==='ภาษาไทย'?thaiLevel(fallbackLevel.replace(/^L/,'')):fallbackLevel;set=s;}
 const set_code=Number(latinDigits(set));
 return WORKSHEET_LEVELS[subject].includes(level)&&worksheetSets(subject,level).includes(set_code)?{level,set_code}:null;
}

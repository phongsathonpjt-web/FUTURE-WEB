'use client'
import { Button as UiButton } from "@/components/ui/button"
export function PrintButton(){return <UiButton type="button" onClick={()=>window.print()}>พิมพ์ A5</UiButton>}

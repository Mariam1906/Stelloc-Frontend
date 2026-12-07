"use client";
import Link from "next/link";
import { trackProductEvent } from "./analytics";
export function HelpShortcut({topic,label="How does this work?"}:{topic:string,label?:string}){
 return <Link className="help-shortcut" href={"/help#"+encodeURIComponent(topic)} onClick={()=>trackProductEvent("help_topic_viewed")}>{label}</Link>;
}

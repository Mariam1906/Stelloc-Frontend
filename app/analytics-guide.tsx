"use client";
import { useEffect } from "react";
import { trackProductEvent } from "./analytics";
export function HelpVisitEvent(){useEffect(()=>trackProductEvent("help_opened"),[]);return null;}

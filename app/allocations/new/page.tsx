"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AllocationForm } from "../../allocation-form";
import { useWorkspace } from "../../workspace-context";
import { HelpShortcut } from "../../help-shortcut";
import { trackProductEvent } from "../../analytics";
export default function CreateAllocationPage() {
  const { account } = useWorkspace();
  const router = useRouter();
  useEffect(()=>trackProductEvent("allocation_started"),[]);
  return <section className="workspace-page narrow-page"><p className="kicker">CREATE · STELLAR TESTNET</p><h1>Set up a protected allocation</h1><p>Follow the steps, check the contract-enforced restrictions, then use your owner wallet to sign. The unsigned draft stays on this device until you submit or clear it. <HelpShortcut topic="allocations" label="Understanding allocation rules" /></p><AllocationForm account={account} onCreated={(id) => router.push(`/allocations/${encodeURIComponent(id)}`)} /></section>;
}

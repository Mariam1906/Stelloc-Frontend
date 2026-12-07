"use client";
import { useSyncExternalStore } from "react";
import { EMPTY_NOTIFICATIONS, markAllRead, notificationSnapshot, preferenceSnapshot, setNotificationRead, setPreference, subscribeNotifications, subscribePreference } from "./notification-store";
import { getReceipts } from "./receipts";
export function NotificationCenter() {
  const items = useSyncExternalStore(subscribeNotifications, notificationSnapshot, () => EMPTY_NOTIFICATIONS);
  const enabled = useSyncExternalStore(subscribePreference, preferenceSnapshot, () => false);
  const unread = items.filter((item) => !item.read).length;
  return <section className="notifications" id="notifications" aria-labelledby="notifications-title">
    <p className="kicker">ACTIVITY AND ALERTS</p><h2 id="notifications-title">Notification centre {enabled && unread ? <small>({unread} unread)</small> : null}</h2>
    <p>This browser-only inbox can show transaction receipts and organisation changes made here. It does not deliver server-side pending-approval, rejection, expiry or reconciliation alerts; those require an authenticated backend notification feed.</p>
    <div className="filter-panel">
      <label className="confirm-check"><input type="checkbox" checked={enabled} onChange={(e) => setPreference(e.target.checked)} /> Enable in-app notifications on this browser</label>
      <p>Emails and SMS are not available until a verified opt-in delivery service is implemented. Nothing is sent to either channel.</p>
      {enabled && <><div className="review-actions"><button className="secondary" type="button" disabled={!unread} onClick={markAllRead}>Mark all read</button><a href="#receipts">See transaction receipts ({getReceipts().length})</a></div>
      {items.length ? <ul className="notification-list">{items.map((item) => <li key={item.id} className={item.read ? "read" : "unread"}>
        <strong>{item.title}</strong><span> · {new Date(item.createdAt).toLocaleString()}</span><p>{item.detail}</p>
        <div className="review-actions"><a href={item.href} onClick={() => setNotificationRead(item.id, true)}>View related workspace</a><button type="button" className="secondary" onClick={() => setNotificationRead(item.id, !item.read)}>{item.read ? "Mark unread" : "Mark read"}</button></div>
      </li>)}</ul> : <p className="status-note">No local notifications yet.</p>}</>}
      {!enabled && <p className="status-note">In-app notifications are off. No notification prompts will appear.</p>}
    </div>
  </section>;
}

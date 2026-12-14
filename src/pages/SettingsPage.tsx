import { useEffect, useState, type FormEvent } from "react";
import { Blocks, LoaderCircle, LogOut, Mail, MessageCircle, MessageSquareText, Plus, RefreshCw, Settings2, ShieldCheck, Users } from "lucide-react";
import type { ApiPrivacyRequest, ApiSettings, ApiTeam, ApiTeamContext, TeamPermission, TeamRole } from "../api";
import { crmApi, setActiveWorkspaceId } from "../api";
import { Badge, PageHeading } from "../components/Shared";

const tabs = ["General", "Users & roles", "Consent & suppression", "Security & privacy", "Integrations"];

const roleDefaults: Record<Exclude<TeamRole, "super_admin">, TeamPermission[]> = {
  admin: ["contacts:read", "contacts:write", "audiences:read", "audiences:write", "campaigns:read", "campaigns:write", "templates:read", "templates:write", "categories:read", "categories:write", "files:read", "files:write", "reports:read", "audit:read", "settings:read", "settings:manage", "integrations:read", "integrations:manage", "team:manage"],
  manager: ["contacts:read", "contacts:write", "audiences:read", "audiences:write", "campaigns:read", "campaigns:write", "templates:read", "templates:write", "categories:read", "categories:write", "files:read", "files:write", "reports:read", "audit:read"],
  member: ["contacts:read", "contacts:write", "audiences:read", "audiences:write", "campaigns:read"],
  viewer: ["contacts:read", "audiences:read", "campaigns:read", "templates:read", "categories:read", "files:read", "reports:read", "audit:read", "settings:read"],
};

const permissionGroups: { label: string; read: TeamPermission; write?: TeamPermission }[] = [
  { label: "Contacts", read: "contacts:read", write: "contacts:write" },
  { label: "Audiences", read: "audiences:read", write: "audiences:write" },
  { label: "Campaigns", read: "campaigns:read", write: "campaigns:write" },
  { label: "Templates", read: "templates:read", write: "templates:write" },
  { label: "Categories", read: "categories:read", write: "categories:write" },
  { label: "Files", read: "files:read", write: "files:write" },
  { label: "Reports", read: "reports:read" },
  { label: "Audit log", read: "audit:read" },
  { label: "Workspace settings", read: "settings:read", write: "settings:manage" },
  { label: "Integrations", read: "integrations:read", write: "integrations:manage" },
  { label: "Team management", read: "team:manage" },
];

function toggleAccess(current: TeamPermission[], permission: TeamPermission): TeamPermission[] {
  const group = permissionGroups.find((item) => item.read === permission || item.write === permission);
  const next = new Set(current);
  if (next.has(permission)) {
    next.delete(permission);
    if (group?.read === permission && group.write) next.delete(group.write);
  } else {
    next.add(permission);
    if (group?.write === permission) next.add(group.read);
  }
  return [...next];
}

function TeamAccessPanel({ recordAudit, notify }: { recordAudit: (activity: string, details: string, eventType: string) => void; notify: (message: string) => void }) {
  const [context, setContext] = useState<ApiTeamContext | null>(null);
  const [team, setTeam] = useState<ApiTeam | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Exclude<TeamRole, "super_admin">>("member");
  const [invitePermissions, setInvitePermissions] = useState<TeamPermission[]>(roleDefaults.member);
  const [sending, setSending] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [memberDrafts, setMemberDrafts] = useState<Record<string, { role: Exclude<TeamRole, "super_admin">; permissions: TeamPermission[] }>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    crmApi.getTeamContext().then(async (value) => {
      if (!active) return;
      setContext(value);
      if (value.permissions.includes("team:manage")) {
        const roster = await crmApi.getTeam();
        if (active) setTeam(roster);
      } else if (active) setTeam(null);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Could not load workspace access.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload]);

  useEffect(() => {
    if (!team) return;
    setMemberDrafts(Object.fromEntries(team.members.filter((member) => !member.isOwner).map((member) => [member.userId, {
      role: member.role as Exclude<TeamRole, "super_admin">,
      permissions: member.permissions,
    }])));
  }, [team]);

  const togglePermission = (permission: TeamPermission) => setInvitePermissions((current) => toggleAccess(current, permission));

  const invite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSending(true);
    setError("");
    setInviteUrl("");
    try {
      const result = await crmApi.inviteTeamMember({ email: inviteEmail.trim(), role: inviteRole, permissions: invitePermissions });
      setInviteUrl(result.inviteUrl);
      setInviteEmail("");
      recordAudit("Invited workspace member", `${result.email} · ${result.role}`, "Team access");
      notify(result.emailSent ? `Invitation sent to ${result.email}` : `Invitation created for ${result.email}; copy the invite link to share it`);
      setReload((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create the invitation.");
    } finally { setSending(false); }
  };

  const saveMemberAccess = async (userId: string) => {
    const draft = memberDrafts[userId];
    if (!draft) return;
    try {
      await crmApi.updateTeamMember(userId, draft);
      notify("Member access updated");
      setEditingUserId(null);
      setReload((value) => value + 1);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update member access."); }
  };

  const toggleMemberPermission = (userId: string, permission: TeamPermission) => setMemberDrafts((current) => {
    const draft = current[userId];
    if (!draft) return current;
    return { ...current, [userId]: { ...draft, permissions: toggleAccess(draft.permissions, permission) } };
  });

  const removeMember = async (userId: string) => {
    try {
      await crmApi.removeTeamMember(userId);
      notify("Workspace member removed");
      setReload((value) => value + 1);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not remove this member."); }
  };

  const copyInvite = async () => {
    try { await navigator.clipboard.writeText(inviteUrl); notify("Invitation link copied"); }
    catch { setError("Could not copy the invitation link. Select and copy it manually."); }
  };

  if (loading) return <div className="analytics-state" role="status"><LoaderCircle size={18} className="auth-spinner" />Loading workspace access...</div>;
  if (error && !context) return <div className="analytics-state error" role="alert">{error}</div>;
  if (!context) return null;
  const canManage = context.permissions.includes("team:manage");

  return <div className="team-access-panel">
    {context.workspaces.length > 1 && <label className="form-label">Workspace<select value={context.workspaceId} onChange={async (event) => {
      const id = event.target.value;
      try { await crmApi.selectWorkspace(id); setActiveWorkspaceId(id); window.location.reload(); }
      catch (reason) { setError(reason instanceof Error ? reason.message : "Could not switch workspace."); }
    }}>{context.workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name} · {workspace.role.replace("_", " ")}</option>)}</select></label>}
    <div className="superadmin-notice"><span><ShieldCheck size={18} /></span><div><b>{context.role === "super_admin" ? "Workspace super-admin" : `Workspace ${context.role.replace("_", " ")}`}</b><p>{context.workspaceName} · Access is controlled by your assigned permissions.</p></div><Badge tone="neutral">{canManage ? "Manage team" : "Member access"}</Badge></div>
    {error && <p className="validation-message" role="alert">{error}</p>}
    {canManage && <>
      <div className="privacy-request-form"><div><h3>Invite a teammate</h3><p>Invite by email, choose a role, and set the CRM areas they can read or manage. Invitations expire after 7 days.</p></div>
        <form className="team-invite-form" onSubmit={(event) => void invite(event)}>
          <div className="field-pair"><label className="form-label">Email address<input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="teammate@example.com" required /></label><label className="form-label">Role<select value={inviteRole} onChange={(event) => { const role = event.target.value as Exclude<TeamRole, "super_admin">; setInviteRole(role); setInvitePermissions(roleDefaults[role]); }}><option value="admin">Admin</option><option value="manager">Manager</option><option value="member">Member</option><option value="viewer">Viewer</option></select></label></div>
          <div className="team-permission-grid" aria-label="Access permissions">{permissionGroups.map((group) => <div className="team-permission-row" key={group.label}><b>{group.label}</b><label><input type="checkbox" checked={invitePermissions.includes(group.read)} onChange={() => togglePermission(group.read)} /> Read</label>{group.write && <label><input type="checkbox" checked={invitePermissions.includes(group.write)} onChange={() => togglePermission(group.write!)} /> Manage</label>}</div>)}</div>
          <button className="btn primary" type="submit" disabled={sending || !inviteEmail.trim()}>{sending ? <LoaderCircle size={15} className="auth-spinner" /> : <Plus size={15} />}{sending ? "Sending invitation..." : "Send invitation"}</button>
        </form>
      </div>
      {inviteUrl && <div className="preference-row"><div><b>Invitation link</b><small>{inviteUrl}</small></div><button type="button" className="btn secondary" onClick={() => void copyInvite()}>Copy link</button></div>}
      <div className="team-roster"><h3>Workspace members</h3>{team?.members.map((member) => <div className="team-member-card" key={member.userId}><div className="preference-row"><div><b>{member.name || member.email}</b><small>{member.email} · {member.permissions.length} permissions</small></div><div className="team-member-actions">{member.isOwner ? <Badge tone="neutral">Super-admin</Badge> : <><button type="button" className="btn secondary" onClick={() => setEditingUserId((current) => current === member.userId ? null : member.userId)}>{editingUserId === member.userId ? "Close" : "Edit access"}</button><button type="button" className="btn secondary" onClick={() => void removeMember(member.userId)}>Remove</button></>}</div></div>{editingUserId === member.userId && memberDrafts[member.userId] && <div className="team-member-editor"><label className="form-label">Role<select value={memberDrafts[member.userId].role} onChange={(event) => { const role = event.target.value as Exclude<TeamRole, "super_admin">; setMemberDrafts((current) => ({ ...current, [member.userId]: { role, permissions: roleDefaults[role] } })); }}><option value="admin">Admin</option><option value="manager">Manager</option><option value="member">Member</option><option value="viewer">Viewer</option></select></label><div className="team-permission-grid">{permissionGroups.map((group) => <div className="team-permission-row" key={group.label}><b>{group.label}</b><label><input type="checkbox" checked={memberDrafts[member.userId].permissions.includes(group.read)} onChange={() => toggleMemberPermission(member.userId, group.read)} /> Read</label>{group.write && <label><input type="checkbox" checked={memberDrafts[member.userId].permissions.includes(group.write)} onChange={() => toggleMemberPermission(member.userId, group.write!)} /> Manage</label>}</div>)}</div><button type="button" className="btn primary" onClick={() => void saveMemberAccess(member.userId)}>Save access</button></div>}</div>)}</div>
      {!!team?.invitations.length && <div className="team-roster"><h3>Pending invitations</h3>{team.invitations.map((invite) => <div className="preference-row" key={invite.id}><div><b>{invite.email}</b><small>{invite.role} · expires {new Date(invite.expiresAt).toLocaleDateString()}</small></div><button type="button" className="btn secondary" onClick={async () => { await crmApi.cancelTeamInvitation(invite.id); setReload((value) => value + 1); }}>Cancel</button></div>)}</div>}
    </>}
  </div>;
}

export function Settings({ account, onSignOut, notify, recordAudit, onWorkspaceNameChange }: {
  account: { name: string; email: string };
  onSignOut: () => Promise<string | null>;
  notify: (message: string) => void;
  recordAudit: (activity: string, details: string, eventType: string) => void;
  onWorkspaceNameChange: (name: string) => void;
}) {
  const [tab, setTab] = useState("General");
  const [settings, setSettings] = useState<ApiSettings | null>(null);
  const [workspaceName, setWorkspaceName] = useState("");
  const [timezone, setTimezone] = useState("Africa/Lagos");
  const [senderName, setSenderName] = useState("");
  const [auditRetentionDays, setAuditRetentionDays] = useState(15);
  const [savingRetention, setSavingRetention] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [privacyRequestType, setPrivacyRequestType] = useState<ApiPrivacyRequest["requestType"]>("Access");
  const [privacyRequestEmail, setPrivacyRequestEmail] = useState("");
  const [savingPrivacyRequest, setSavingPrivacyRequest] = useState(false);
  const [privacyError, setPrivacyError] = useState("");
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [zohoTestState, setZohoTestState] = useState<{ status: "idle" | "checking" | "success" | "error"; message: string }>({ status: "idle", message: "" });
  const [termiiTestState, setTermiiTestState] = useState<{ status: "idle" | "checking" | "success" | "error"; message: string }>({ status: "idle", message: "" });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    crmApi.getSettings().then((response) => {
      if (!active) return;
      setSettings(response);
      setWorkspaceName(response.workspace.organizationName);
      setTimezone(response.workspace.timezone);
      setSenderName(response.workspace.senderName);
      setAuditRetentionDays(response.workspace.auditRetentionDays ?? 15);
    }).catch((error: unknown) => {
      if (active) setLoadError(error instanceof Error ? error.message : "Could not load settings from the CRM API.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const saveSettings = async () => {
    setSaving(true);
    setSaveError("");
    try {
      const saved = await crmApi.updateSettings({ organizationName: workspaceName, timezone, senderName });
      setSettings((current) => current ? { ...current, workspace: saved } : current);
      onWorkspaceNameChange(saved.organizationName);
      recordAudit("Updated workspace settings", `${saved.organizationName}  |  ${saved.timezone}`, "Settings updated");
      notify("Workspace settings saved");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not save workspace settings.";
      setSaveError(message);
      notify(`Could not save settings: ${message}`);
    } finally { setSaving(false); }
  };

  const saveAuditRetention = async () => {
    setSavingRetention(true);
    setSaveError("");
    try {
      const saved = await crmApi.updateAuditRetention(auditRetentionDays);
      setSettings((current) => current ? { ...current, workspace: saved } : current);
      recordAudit("Updated audit retention", `Audit events retained for ${saved.auditRetentionDays} days`, "Settings updated");
      notify("Audit retention saved");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not save audit retention.";
      setSaveError(message);
      notify(`Could not save audit retention: ${message}`);
    } finally { setSavingRetention(false); }
  };

  const logPrivacyRequest = async () => {
    const email = privacyRequestEmail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setPrivacyError("Enter a valid contact email address.");
      return;
    }
    setSavingPrivacyRequest(true);
    setPrivacyError("");
    try {
      const saved = await crmApi.createPrivacyRequest({ requestType: privacyRequestType, email });
      setSettings((current) => current ? { ...current, privacyRequests: [saved, ...current.privacyRequests].slice(0, 100) } : current);
      setPrivacyRequestEmail("");
      recordAudit("Logged data rights request", `${saved.requestType}  |  ${saved.email}`, "Privacy request");
      notify("Data rights request saved");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not save the privacy request.";
      setPrivacyError(message);
      notify(`Could not save privacy request: ${message}`);
    } finally { setSavingPrivacyRequest(false); }
  };

  const testZohoConnection = async () => {
    setZohoTestState({ status: "checking", message: "Checking Zoho Campaigns credentials and API access..." });
    try {
      const result = await crmApi.testZohoCampaignsConnection();
      setZohoTestState({ status: "success", message: `${result.provider} connection succeeded.` });
    } catch (error) {
      setZohoTestState({ status: "error", message: error instanceof Error ? error.message : "Could not connect to Zoho Campaigns." });
    }
  };

  const testTermiiConnection = async () => {
    setTermiiTestState({ status: "checking", message: "Checking the Termii API key and registered sender IDs..." });
    try {
      const result = await crmApi.testTermiiConnection();
      const senderStatus = result.senderId
        ? result.senderIdStatus
          ? `${result.senderId} is ${result.senderIdStatus}`
          : `${result.senderId} was not found in the registered sender IDs`
        : "No default sender ID is configured";
      setTermiiTestState({
        status:
          result.senderIdStatus?.toLowerCase() === "active"
            ? "success"
            : "error",
        message: `${result.provider} connected  |  Wallet ${result.balance.toFixed(2)} ${result.currency}  |  ${senderStatus}`,
      });
    } catch (error) {
      setTermiiTestState({ status: "error", message: error instanceof Error ? error.message : "Could not connect to Termii." });
    }
  };

  const signedInitials = (account.name || account.email).trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");
  const integrationCards = settings ? [
    { key: "email", name: settings.integrations.email.provider, detail: "Email campaigns", status: settings.integrations.email.configured, sender: settings.integrations.email.sender, icon: <Mail size={17} />, tone: "mail-icon" },
    { key: "sms", name: settings.integrations.sms.provider, detail: "Bulk SMS", status: settings.integrations.sms.configured, sender: settings.integrations.sms.sender, icon: <MessageSquareText size={17} />, tone: "sms-icon" },
    { key: "whatsapp", name: settings.integrations.whatsapp.provider, detail: "WhatsApp campaigns", status: settings.integrations.whatsapp.configured, sender: settings.integrations.whatsapp.sender, icon: <MessageCircle size={17} />, tone: "whatsapp-icon" },
  ] : [];

  return <>
    <PageHeading eyebrow="YOUR WORKSPACE" title="Settings" desc="Manage workspace preferences, consent policies and connected services." />
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">{tabs.map((name, index) => <button type="button" className={tab === name ? "active" : ""} aria-current={tab === name ? "page" : undefined} onClick={() => setTab(name)} key={name}>{[<Settings2 size={16} />, <Users size={16} />, <ShieldCheck size={16} />, <ShieldCheck size={16} />, <Blocks size={16} />][index]}{name}</button>)}</nav>
      <section className="panel settings-panel">
        <div className="settings-section-heading"><h2>{tab}</h2><p>{tab === "General" ? "Configure your organization profile and display preferences." : tab === "Users & roles" ? "Invite teammates, assign roles, and control which parts of the workspace they can use." : tab === "Consent & suppression" ? "Review the consent checks applied before campaign sends." : tab === "Security & privacy" ? "Review authentication and persist data rights requests." : "View provider configuration held securely by the CRM API."}</p></div>
        {loadError ? <div className="analytics-state error" role="alert"><b>Could not load settings</b><span>{loadError}</span><button className="btn secondary" onClick={() => setReloadKey((value) => value + 1)}><RefreshCw size={14} /> Retry</button></div> : loading || !settings ? <div className="analytics-state" role="status"><LoaderCircle size={18} className="auth-spinner" />Loading settings from the CRM API...</div> : <>
          {tab === "General" && <>
            <div className="settings-section-heading organization-profile-heading"><h3>Organization profile</h3><p>These profile preferences are saved for your signed-in account.</p></div>
            <div className="organization-account-card"><div className="avatar user-avatar">{signedInitials}</div><div className="organization-account-details"><b>{account.name || account.email}</b><small>{account.email}</small></div><button className="btn secondary" onClick={() => { setSignOutError(""); setConfirmSignOut(true); }}><LogOut size={15} /> Sign out</button></div>
            <label className="form-label">Organization name<input maxLength={120} value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} /></label>
            <label className="form-label">Workspace timezone preference<select value={timezone} onChange={(event) => setTimezone(event.target.value)}><option>Africa/Lagos</option><option>UTC</option><option>Europe/London</option><option>America/New_York</option></select><small className="settings-hint">Saved to your workspace profile. Campaign send scheduling uses the timezone configured for the delivery provider.</small></label>
            <label className="form-label">Workspace sender label<input maxLength={80} value={senderName} onChange={(event) => setSenderName(event.target.value)} /><small className="settings-hint">Saved as workspace profile information. The active sender name must be configured with the delivery provider.</small></label>
            {saveError && <p className="validation-message" role="alert">{saveError}</p>}
            <div className="settings-save"><small>{settings.workspace.updatedAt ? `Last saved ${new Date(settings.workspace.updatedAt).toLocaleString()}` : "Not saved yet"}</small><button className="btn primary" disabled={saving || !workspaceName.trim() || !senderName.trim()} onClick={() => void saveSettings()}>{saving && <LoaderCircle size={15} className="auth-spinner" />}{saving ? "Saving..." : "Save settings"}</button></div>
          </>}
          {tab === "Users & roles" && <TeamAccessPanel recordAudit={recordAudit} notify={notify} />}
          {tab === "Consent & suppression" && <><div className="consent-info"><ShieldCheck size={18} /><div><b>Consent checks run before sending</b><p>Campaign recipients must be subscribed for the selected channel. New contacts default to subscribed on all channels.</p></div></div>{([["Email campaign suppression", settings.policies.emailConsentRequiredForSend], ["SMS campaign suppression", settings.policies.smsConsentRequiredForSend], ["WhatsApp campaign suppression", settings.policies.whatsappConsentRequiredForSend]] as const).map(([label, enabled]) => <div className="preference-row" key={label}><div><b>{label}</b><small>Enforced by the CRM API before campaign delivery</small></div><Badge tone={enabled ? "Subscribed" : "neutral"}>{enabled ? "Enforced" : "Not enabled"}</Badge></div>)}<div className="preference-row"><div><b>Default consent for imported contacts</b><small>New and imported contacts default to subscribed on all channels</small></div><Badge tone="neutral">{settings.policies.importedContactsDefaultConsent}</Badge></div></>}
          {tab === "Security & privacy" && <div className="security-privacy-settings"><div className="consent-info"><ShieldCheck size={18} /><div><b>Authentication</b><p>API requests are verified against Neon Auth. Multi-factor policy is managed by the identity provider and is not changed from CRM settings.</p></div><Badge tone="neutral">{settings.policies.twoFactorManagedBy}</Badge></div><div className="privacy-request-form"><div><h3>Audit log retention</h3><p>Older audit events are automatically deleted. Choose a retention period from 10 to 30 days.</p></div><label className="form-label">Retain audit events<select value={auditRetentionDays} onChange={(event) => setAuditRetentionDays(Number(event.target.value))}>{Array.from({ length: 21 }, (_, index) => index + 10).map((days) => <option key={days} value={days}>{days} days</option>)}</select></label>{saveError && <p className="validation-message" role="alert">{saveError}</p>}<button className="btn primary" disabled={savingRetention || auditRetentionDays === settings.workspace.auditRetentionDays} onClick={() => void saveAuditRetention()}>{savingRetention ? <LoaderCircle size={15} className="auth-spinner" /> : <ShieldCheck size={15} />}{savingRetention ? "Saving…" : "Save retention"}</button></div><div className="privacy-request-form"><div><h3>Data rights requests</h3><p>Record access, correction, and deletion requests for follow-up.</p></div><div className="field-pair"><label className="form-label">Request type<select value={privacyRequestType} onChange={(event) => setPrivacyRequestType(event.target.value as ApiPrivacyRequest["requestType"])}><option>Access</option><option>Correction</option><option>Deletion</option></select></label><label className="form-label">Contact email<input type="email" maxLength={254} value={privacyRequestEmail} onChange={(event) => { setPrivacyRequestEmail(event.target.value); setPrivacyError(""); }} placeholder="name@example.com" /></label></div>{privacyError && <p className="validation-message" role="alert">{privacyError}</p>}<button className="btn primary" disabled={savingPrivacyRequest} onClick={() => void logPrivacyRequest()}>{savingPrivacyRequest ? <LoaderCircle size={15} className="auth-spinner" /> : <Plus size={15} />}{savingPrivacyRequest ? "Saving request..." : "Log request"}</button></div><div className="privacy-request-list"><h3>Request register</h3>{settings.privacyRequests.length ? settings.privacyRequests.map((request) => <div className="preference-row" key={request.id}><span><b>{request.requestType} request</b><small>{request.email}  |  {new Date(request.createdAt).toLocaleString()}</small></span><Badge tone="neutral">{request.status}</Badge></div>) : <p className="empty-subtext">No data rights requests have been recorded.</p>}</div><p className="settings-disclaimer">A logged request is a tracking record; verify the requester and complete the request through your privacy workflow.</p></div>}
          {tab === "Integrations" && <><div className="integration-grid">{integrationCards.map((integration) => <div className="integration-card" key={integration.key}><div className={`channel-icon ${integration.tone}`}>{integration.icon}</div><div><b>{integration.name}</b><small>{integration.detail}{integration.sender ? `  |  ${integration.sender}` : ""}</small></div><Badge tone={integration.status ? "Subscribed" : "neutral"}>{integration.status ? "Configured" : "Not configured"}</Badge></div>)}</div><div className="provider-setup"><div><h3>Provider credentials</h3><p>Credentials remain on the CRM API and are never returned to this browser. Configure missing values in the backend hosting environment.</p></div><ul><li>Email campaigns use Zoho Campaigns credentials.</li><li>Bulk SMS uses Termii and its configured sender ID.</li><li>WhatsApp campaigns use Zoho CPaaS and an approved sender.</li></ul></div><section className="zoho-setup-guide"><div className="zoho-setup-heading"><div><h3>Connect Termii Bulk SMS</h3><p>Verify the API key, wallet balance, and registered sender ID without sending a text.</p></div><button type="button" className="btn secondary" disabled={termiiTestState.status === "checking"} onClick={() => void testTermiiConnection()}>{termiiTestState.status === "checking" ? <LoaderCircle size={15} className="auth-spinner" /> : <RefreshCw size={15} />}{termiiTestState.status === "checking" ? "Testing..." : "Test connection"}</button></div><ol><li>In Render, open the <b>cephas-crm-api</b> service environment and set <code>TERMII_API_KEY</code> to your private Termii API key.</li><li>Set <code>TERMII_SENDER_ID</code> to a sender ID with <b>active</b> status in your Termii account. Sender IDs must be 3 to 11 characters; letters, numbers, and spaces are allowed.</li><li>Keep <code>TERMII_COUNTRY_CODE</code> as <code>234</code> for Nigerian numbers. Set <code>TERMII_BASE_URL</code> to the base URL shown in your Termii dashboard if it differs from the default.</li><li>Use the <code>generic</code> channel for promotional bulk SMS. Termii must enable the <code>dnd</code> channel on your account before it can be used.</li></ol><div className="zoho-env-vars"><code>TERMII_API_KEY</code><code>TERMII_SENDER_ID</code><code>TERMII_COUNTRY_CODE</code><code>TERMII_CHANNEL</code><code>TERMII_BASE_URL</code></div>{termiiTestState.message && <p className={`zoho-test-result ${termiiTestState.status}`} role={termiiTestState.status === "error" ? "alert" : "status"}>{termiiTestState.message}</p>}<p className="settings-hint"><a href="https://developers.termii.com/messaging-api" target="_blank" rel="noreferrer">Termii bulk messaging API</a>  |  <a href="https://developers.termii.com/sender-id" target="_blank" rel="noreferrer">Termii sender ID status</a></p></section><section className="zoho-setup-guide"><div className="zoho-setup-heading"><div><h3>Connect Zoho Campaigns</h3><p>Create a Self Client in Zoho, grant the required scopes, then save its credentials in the CRM API environment.</p></div><button type="button" className="btn secondary" disabled={zohoTestState.status === "checking" || !settings.integrations.email.configured} onClick={() => void testZohoConnection()}>{zohoTestState.status === "checking" ? <LoaderCircle size={15} className="auth-spinner" /> : <RefreshCw size={15} />}{zohoTestState.status === "checking" ? "Testing..." : "Test connection"}</button></div><ol><li>Open the <a href="https://api-console.zoho.com/" target="_blank" rel="noreferrer">Zoho API Console</a>, create a <b>Self Client</b>, and copy its Client ID and Client Secret.</li><li>Generate a grant code for <code>ZohoCampaigns.campaign.ALL,ZohoCampaigns.contact.CREATE,ZohoCampaigns.contact.UPDATE</code>. Use the code to generate a refresh token. Keep the refresh token private.</li><li>In Zoho Campaigns, make sure the sender email is verified and approved for campaign sending. If your account uses topic management, open its Topics settings, copy the topic assigned to these recipients, and set <code>ZOHO_CAMPAIGNS_TOPIC_ID</code> to that topic ID in Render. The CRM subscribes recipients to this topic before campaign creation; a mismatched topic will leave the campaign with no eligible recipients.</li><li>In Render, open the <b>cephas-crm-api</b> service's Environment page and set the values below. Use the matching accounts and Campaigns domains for your Zoho data center.</li></ol><div className="zoho-env-vars"><code>ZOHO_CAMPAIGNS_CLIENT_ID</code><code>ZOHO_CAMPAIGNS_CLIENT_SECRET</code><code>ZOHO_CAMPAIGNS_REFRESH_TOKEN</code><code>ZOHO_CAMPAIGNS_FROM_EMAIL</code><code>ZOHO_CAMPAIGNS_ACCOUNTS_URL</code><code>ZOHO_CAMPAIGNS_API_URL</code><code>ZOHO_CAMPAIGNS_TOPIC_ID</code></div><p className="settings-hint">Use <code>https://accounts.zoho.com</code> and <code>https://campaigns.zoho.com/api/v1.1</code> for Zoho's US data center. For EU, India, Australia, Japan, or China, change both URLs to the domains shown in your Zoho Campaigns account. <code>API_PUBLIC_URL</code> is set from Render's service URL when available.</p>{zohoTestState.message && <p className={`zoho-test-result ${zohoTestState.status}`} role={zohoTestState.status === "error" ? "alert" : "status"}>{zohoTestState.message}</p>}<p className="settings-hint"><a href="https://www.zoho.com/campaigns/help/developers/access-token.html" target="_blank" rel="noreferrer">Zoho Campaigns OAuth scopes and token guide</a>  |  <a href="https://www.zoho.com/campaigns/help/developers/data-centers.html" target="_blank" rel="noreferrer">Zoho data center URLs</a>  |  <a href="https://www.zoho.com/campaigns/help/developers/create-campaign.html" target="_blank" rel="noreferrer">Campaign topic requirements</a></p></section></>}
        </>}
      </section>
    </div>
    {confirmSignOut && <div className="category-confirm" role="alertdialog" aria-modal="true" aria-labelledby="signout-title"><div className="category-confirm-card"><div className="danger-icon"><LogOut size={18} /></div><h2 id="signout-title">Sign out of Cephas CRM?</h2><p>You'll need to sign in again to access this workspace.</p>{signOutError && <p className="validation-message" role="alert">{signOutError}</p>}<div className="category-confirm-actions"><button className="btn secondary" disabled={signingOut} onClick={() => setConfirmSignOut(false)}>Cancel</button><button className="btn danger" disabled={signingOut} onClick={async () => { setSigningOut(true); try { const error = await onSignOut(); if (error) setSignOutError(error); else setConfirmSignOut(false); } catch (error) { setSignOutError(error instanceof Error ? error.message : "Could not sign out. Please try again."); } finally { setSigningOut(false); } }}>{signingOut ? "Signing out..." : "Sign out"}</button></div></div></div>}
  </>;
}

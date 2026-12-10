"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { Heading } from "@/components/typography/Heading"
import { Text } from "@/components/typography/Text"
import { createAuthClient } from "@/lib/auth/client"
import type { Database } from "@/supabase/types/database"
import styles from "./client-workspace.module.css"

type ClientRow = Database["public"]["Tables"]["business_clients"]["Row"]
type LeadRow = Database["public"]["Tables"]["business_public_leads"]["Row"]
type ContactRow = Database["public"]["Tables"]["business_client_contacts"]["Row"]
type InteractionRow = Database["public"]["Tables"]["business_client_interactions"]["Row"]
type InteractionKind = "call" | "email" | "meeting" | "note" | "other"

type ClientForm = {
  client_name: string
  company_name: string
  primary_contact_name: string
  email: string
  phone: string
  billing_address: string
  notes: string
}

type ContactForm = {
  full_name: string
  title: string
  email: string
  phone: string
  notes: string
}

type InteractionForm = {
  kind: InteractionKind
  subject: string
  details: string
  happened_at: string
}

const blankClient: ClientForm = {
  client_name: "",
  company_name: "",
  primary_contact_name: "",
  email: "",
  phone: "",
  billing_address: "",
  notes: "",
}

const blankContact: ContactForm = {
  full_name: "",
  title: "",
  email: "",
  phone: "",
  notes: "",
}

const blankInteraction: InteractionForm = {
  kind: "note",
  subject: "",
  details: "",
  happened_at: localDateTimeValue(),
}

function localDateTimeValue() {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 16)
}

export function ClientWorkspace() {
  const supabase = useMemo(() => createAuthClient(), [])
  const [workspaceId, setWorkspaceId] = useState<string | null>(null)
  const [clients, setClients] = useState<ClientRow[]>([])
  const [leads, setLeads] = useState<LeadRow[]>([])
  const [selectedClient, setSelectedClient] = useState<ClientRow | null>(null)
  const [contacts, setContacts] = useState<ContactRow[]>([])
  const [interactions, setInteractions] = useState<InteractionRow[]>([])
  const [clientForm, setClientForm] = useState<ClientForm>(blankClient)
  const [contactForm, setContactForm] = useState<ContactForm>(blankContact)
  const [interactionForm, setInteractionForm] = useState<InteractionForm>(blankInteraction)
  const [showClientForm, setShowClientForm] = useState(false)
  const [showContactForm, setShowContactForm] = useState(false)
  const [showInteractionForm, setShowInteractionForm] = useState(false)
  const [editingClient, setEditingClient] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const loadClients = useCallback(async (id: string) => {
    const { data, error: loadError } = await supabase
      .from("business_clients")
      .select("*")
      .eq("workspace_id", id)
      .order("updated_at", { ascending: false })

    if (loadError) throw loadError
    setClients(data ?? [])
    return data ?? []
  }, [supabase])

  const loadLeads = useCallback(async (id: string) => {
    const { data, error: loadError } = await supabase.from("business_public_leads")
      .select("*").eq("workspace_id", id).order("created_at", { ascending: false })
    if (loadError) throw loadError
    setLeads(data ?? [])
    return data ?? []
  }, [supabase])

  const loadContacts = useCallback(async (client: ClientRow) => {
    const { data, error: loadError } = await supabase
      .from("business_client_contacts")
      .select("*")
      .eq("workspace_id", client.workspace_id)
      .eq("client_id", client.id)
      .order("is_primary", { ascending: false })
      .order("full_name", { ascending: true })

    if (loadError) throw loadError
    setContacts(data ?? [])
  }, [supabase])

  const loadInteractions = useCallback(async (client: ClientRow) => {
    const { data, error: loadError } = await supabase
      .from("business_client_interactions")
      .select("*")
      .eq("workspace_id", client.workspace_id)
      .eq("client_id", client.id)
      .order("happened_at", { ascending: false })
      .order("created_at", { ascending: false })

    if (loadError) throw loadError
    setInteractions(data ?? [])
  }, [supabase])

  const initialize = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      if (!authData.user) throw new Error("Sign in to manage client records.")

      const { data: membership, error: membershipError } = await supabase
        .from("business_workspace_members")
        .select("workspace_id")
        .eq("user_id", authData.user.id)
        .eq("status", "active")
        .limit(1)
        .maybeSingle()

      if (membershipError) throw membershipError

      let resolvedWorkspaceId = membership?.workspace_id ?? null
      if (!resolvedWorkspaceId) {
        const { data, error: workspaceError } = await supabase.rpc(
          "business_ensure_workspace",
          { _workspace_name: "Choneise Studio" },
        )
        if (workspaceError) throw workspaceError
        resolvedWorkspaceId = data
      }

      if (!resolvedWorkspaceId) throw new Error("Could not open a business workspace.")
      setWorkspaceId(resolvedWorkspaceId)
      await Promise.all([loadClients(resolvedWorkspaceId), loadLeads(resolvedWorkspaceId)])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load clients.")
    } finally {
      setLoading(false)
    }
  }, [loadClients, loadLeads, supabase])

  useEffect(() => {
    void initialize()
  }, [initialize])

  useEffect(() => {
    if (!selectedClient) {
      setContacts([])
      setInteractions([])
      return
    }
    setError(null)
    void Promise.all([loadContacts(selectedClient), loadInteractions(selectedClient)]).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : "Could not load contacts.")
    })
  }, [loadContacts, loadInteractions, selectedClient])

  const visibleClients = clients.filter((client) => {
    if (!showArchived && client.status === "archived") return false
    const term = search.trim().toLocaleLowerCase()
    if (!term) return true
    return [client.client_name, client.company_name, client.email, client.primary_contact_name]
      .some((value) => value?.toLocaleLowerCase().includes(term))
  })

  function startNewClient() {
    setSelectedClient(null)
    setClientForm(blankClient)
    setEditingClient(false)
    setShowClientForm(true)
    setNotice(null)
    setError(null)
  }

  function startEditingClient(client: ClientRow) {
    setClientForm({
      client_name: client.client_name,
      company_name: client.company_name ?? "",
      primary_contact_name: client.primary_contact_name ?? "",
      email: client.email ?? "",
      phone: client.phone ?? "",
      billing_address: client.billing_address ?? "",
      notes: client.notes,
    })
    setEditingClient(true)
    setShowClientForm(true)
    setError(null)
    setNotice(null)
  }

  async function saveClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    setNotice(null)

    const payload = {
      client_name: clientForm.client_name.trim(),
      company_name: clientForm.company_name.trim() || null,
      primary_contact_name: clientForm.primary_contact_name.trim() || null,
      email: clientForm.email.trim() || null,
      phone: clientForm.phone.trim() || null,
      billing_address: clientForm.billing_address.trim() || null,
      notes: clientForm.notes.trim(),
    }

    try {
      let saved: ClientRow
      if (editingClient && selectedClient) {
        const { data, error: updateError } = await supabase
          .from("business_clients")
          .update(payload)
          .eq("workspace_id", workspaceId)
          .eq("id", selectedClient.id)
          .select("*")
          .single()
        if (updateError) throw updateError
        saved = data
        setNotice("Client details updated.")
      } else {
        const { data, error: insertError } = await supabase
          .from("business_clients")
          .insert({ ...payload, workspace_id: workspaceId })
          .select("*")
          .single()
        if (insertError) throw insertError
        saved = data
        setNotice("Client added.")
      }

      await loadClients(workspaceId)
      setSelectedClient(saved)
      setShowClientForm(false)
      setEditingClient(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this client.")
    } finally {
      setSaving(false)
    }
  }

  async function setClientStatus(client: ClientRow) {
    if (!workspaceId) return
    const nextStatus = client.status === "active" ? "archived" : "active"
    setSaving(true)
    setError(null)
    try {
      const { data, error: updateError } = await supabase
        .from("business_clients")
        .update({ status: nextStatus })
        .eq("workspace_id", workspaceId)
        .eq("id", client.id)
        .select("*")
        .single()
      if (updateError) throw updateError
      await loadClients(workspaceId)
      if (selectedClient?.id === client.id) setSelectedClient(data)
      setNotice(nextStatus === "archived" ? "Client archived." : "Client restored.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this client.")
    } finally {
      setSaving(false)
    }
  }

  async function setLeadStatus(lead: LeadRow, status: LeadRow["status"]) {
    if (!workspaceId || status === "converted") return
    setSaving(true)
    setError(null)
    try {
      const { error: updateError } = await supabase.from("business_public_leads")
        .update({ status }).eq("workspace_id", workspaceId).eq("id", lead.id)
      if (updateError) throw updateError
      await loadLeads(workspaceId)
      setNotice("Lead status updated.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this lead.")
    } finally { setSaving(false) }
  }

  async function convertLead(lead: LeadRow) {
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const { data: clientId, error: convertError } = await supabase.rpc("business_convert_public_lead", { _lead_id: lead.id })
      if (convertError) throw convertError
      const [loadedClients] = await Promise.all([loadClients(workspaceId), loadLeads(workspaceId)])
      const client = loadedClients.find((item) => item.id === clientId)
      if (client) setSelectedClient(client)
      setNotice("Lead converted to a client record.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not convert this lead.")
    } finally { setSaving(false) }
  }

  async function saveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedClient) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const { error: insertError } = await supabase
        .from("business_client_contacts")
        .insert({
          workspace_id: selectedClient.workspace_id,
          client_id: selectedClient.id,
          full_name: contactForm.full_name.trim(),
          title: contactForm.title.trim() || null,
          email: contactForm.email.trim() || null,
          phone: contactForm.phone.trim() || null,
          notes: contactForm.notes.trim(),
          is_primary: contacts.length === 0,
        })
      if (insertError) throw insertError
      await loadContacts(selectedClient)
      setContactForm(blankContact)
      setShowContactForm(false)
      setNotice("Contact added to this client.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add this contact.")
    } finally {
      setSaving(false)
    }
  }

  async function saveInteraction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedClient) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const { error: insertError } = await supabase
        .from("business_client_interactions")
        .insert({
          workspace_id: selectedClient.workspace_id,
          client_id: selectedClient.id,
          kind: interactionForm.kind,
          subject: interactionForm.subject.trim(),
          details: interactionForm.details.trim(),
          happened_at: new Date(interactionForm.happened_at).toISOString(),
        })
      if (insertError) throw insertError
      await loadInteractions(selectedClient)
      setInteractionForm({ ...blankInteraction, happened_at: localDateTimeValue() })
      setShowInteractionForm(false)
      setNotice("Touchpoint added to client history.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add this touchpoint.")
    } finally {
      setSaving(false)
    }
  }

  async function deleteContact(contact: ContactRow) {
    if (!selectedClient || !window.confirm(`Remove ${contact.full_name} from this client?`)) return
    setSaving(true)
    setError(null)
    try {
      const { error: deleteError } = await supabase
        .from("business_client_contacts")
        .delete()
        .eq("workspace_id", selectedClient.workspace_id)
        .eq("client_id", selectedClient.id)
        .eq("id", contact.id)
      if (deleteError) throw deleteError
      await loadContacts(selectedClient)
      setNotice("Contact removed.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove this contact.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <div>
          <Heading as="h1" size="1">{selectedClient ? selectedClient.client_name : "Clients"}</Heading>
          <Text tone="subtle">
            {selectedClient
              ? "Contact details and history for this client."
              : "Keep client details, contacts and working notes together."}
          </Text>
        </div>
        <div className={styles.headerActions}>
          {selectedClient ? (
            <>
              <Button variant="quiet" onClick={() => { setSelectedClient(null); setShowClientForm(false); setNotice(null) }}>
                Back to clients
              </Button>
              <Button onClick={() => startEditingClient(selectedClient)}>Edit client</Button>
            </>
          ) : (
            <Button variant="primary" onClick={startNewClient}>Add client</Button>
          )}
        </div>
      </header>

      {error && <p className={styles.messageError} role="alert">{error}</p>}
      {notice && <p className={styles.messageNotice} role="status">{notice}</p>}

      {loading ? (
        <Card padding="editorial"><Text>Loading client workspace…</Text></Card>
      ) : selectedClient ? (
        <div className={styles.detailLayout}>
          <Card padding="editorial" className={styles.detailCard}>
            {showClientForm ? (
              <ClientFormView
                title="Edit client"
                value={clientForm}
                saving={saving}
                onChange={setClientForm}
                onCancel={() => { setShowClientForm(false); setEditingClient(false) }}
                onSubmit={saveClient}
              />
            ) : (
              <>
                <div className={styles.detailTitle}>
                  <div>
                    <p className={styles.eyebrow}>Client record</p>
                    <Heading as="h2" size="3">{selectedClient.company_name || selectedClient.client_name}</Heading>
                  </div>
                  <span className={`${styles.status} ${selectedClient.status === "active" ? styles.statusActive : styles.statusArchived}`}>
                    {selectedClient.status}
                  </span>
                </div>
                <dl className={styles.details}>
                  <Detail label="Client name" value={selectedClient.client_name} />
                  <Detail label="Primary contact" value={selectedClient.primary_contact_name} />
                  <Detail label="Email" value={selectedClient.email} />
                  <Detail label="Phone" value={selectedClient.phone} />
                  <Detail label="Billing address" value={selectedClient.billing_address} />
                </dl>
                <section className={styles.notesSection}>
                  <Heading as="h3" size="4">Working notes</Heading>
                  <Text>{selectedClient.notes || "No notes have been added."}</Text>
                </section>
                <div className={styles.formActions}>
                  <Button variant="quiet" disabled={saving} onClick={() => void setClientStatus(selectedClient)}>
                    {selectedClient.status === "active" ? "Archive client" : "Restore client"}
                  </Button>
                </div>
              </>
            )}
          </Card>

          <Card padding="editorial" className={styles.contactsCard}>
            <div className={styles.sectionHeading}>
              <div>
                <p className={styles.eyebrow}>People</p>
                <Heading as="h2" size="3">Contacts</Heading>
              </div>
              <Button size="compact" onClick={() => { setShowContactForm((value) => !value); setContactForm(blankContact) }}>
                {showContactForm ? "Cancel" : "Add contact"}
              </Button>
            </div>
            {showContactForm && (
              <ContactFormView
                value={contactForm}
                saving={saving}
                onChange={setContactForm}
                onCancel={() => setShowContactForm(false)}
                onSubmit={saveContact}
              />
            )}
            {contacts.length ? (
              <ul className={styles.contactList}>
                {contacts.map((contact) => (
                  <li className={styles.contactItem} key={contact.id}>
                    <div>
                      <div className={styles.contactName}>
                        <strong>{contact.full_name}</strong>
                        {contact.is_primary && <span className={styles.primaryLabel}>Primary</span>}
                      </div>
                      {contact.title && <p className={styles.contactMeta}>{contact.title}</p>}
                      {(contact.email || contact.phone) && (
                        <p className={styles.contactMeta}>
                          {[contact.email, contact.phone].filter(Boolean).join(" · ")}
                        </p>
                      )}
                      {contact.notes && <p className={styles.contactNotes}>{contact.notes}</p>}
                    </div>
                    <Button size="compact" variant="quiet" disabled={saving} onClick={() => void deleteContact(contact)}>
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            ) : !showContactForm ? (
              <p className={styles.emptyContacts}>No additional contacts yet.</p>
            ) : null}
          </Card>

          <Card padding="editorial" className={styles.historyCard}>
            <div className={styles.sectionHeading}>
              <div>
                <p className={styles.eyebrow}>Client history</p>
                <Heading as="h2" size="3">Touchpoints</Heading>
              </div>
              <Button
                size="compact"
                onClick={() => {
                  setShowInteractionForm((value) => !value)
                  setInteractionForm({ ...blankInteraction, happened_at: localDateTimeValue() })
                }}
              >
                {showInteractionForm ? "Cancel" : "Log touchpoint"}
              </Button>
            </div>
            {showInteractionForm && (
              <InteractionFormView
                value={interactionForm}
                saving={saving}
                onChange={setInteractionForm}
                onCancel={() => setShowInteractionForm(false)}
                onSubmit={saveInteraction}
              />
            )}
            {interactions.length ? (
              <ol className={styles.timeline}>
                {interactions.map((interaction) => (
                  <li className={styles.timelineItem} key={interaction.id}>
                    <span className={styles.timelineMark} aria-hidden="true" />
                    <div className={styles.timelineBody}>
                      <div className={styles.timelineHeading}>
                        <strong>{interaction.subject}</strong>
                        <time dateTime={interaction.happened_at}>
                          {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(interaction.happened_at))}
                        </time>
                      </div>
                      <p className={styles.timelineKind}>{interaction.kind}</p>
                      {interaction.details && <p className={styles.timelineDetails}>{interaction.details}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            ) : !showInteractionForm ? (
              <p className={styles.emptyContacts}>No client touchpoints have been logged.</p>
            ) : null}
          </Card>
        </div>
      ) : (
        <>
          {showClientForm && (
            <Card padding="editorial" className={styles.formCard}>
              <ClientFormView
                title="Add a client"
                value={clientForm}
                saving={saving}
                onChange={setClientForm}
                onCancel={() => setShowClientForm(false)}
                onSubmit={saveClient}
              />
            </Card>
          )}
          <div className={styles.listTools}>
            <label className={styles.searchField}>
              <span>Search clients</span>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, company or email" />
            </label>
            <label className={styles.archivedToggle}>
              <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
              Show archived
            </label>
          </div>
          {leads.length > 0 && <section className={styles.leadsSection} aria-labelledby="incoming-leads-title">
            <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>Portfolio enquiries</p><Heading as="h2" size="3" id="incoming-leads-title">Incoming leads</Heading></div><Text tone="subtle">{leads.filter((lead) => lead.status !== "converted" && lead.status !== "closed").length} open</Text></div>
            <div className={styles.clientList}>{leads.map((lead) => <Card key={lead.id} padding="standard" className={styles.clientCard}>
              <div className={styles.leadHeading}><div><strong>{lead.full_name}</strong><span>{lead.company || "Individual"} · <a href={`mailto:${lead.email}`}>{lead.email}</a></span></div><time dateTime={lead.created_at}>{new Date(lead.created_at).toLocaleDateString()}</time></div>
              <p className={styles.leadMessage}>{lead.message}</p>
              <div className={styles.clientCardActions}><label className={styles.leadStatus}>Status<select value={lead.status} disabled={saving || lead.status === "converted"} onChange={(event) => void setLeadStatus(lead, event.target.value as LeadRow["status"])}><option value="new">New</option><option value="contacted">Contacted</option><option value="qualified">Qualified</option><option value="converted">Converted</option><option value="closed">Closed</option></select></label>{lead.status === "converted" && lead.converted_client_id ? <Button size="compact" variant="quiet" onClick={() => { const client = clients.find((item) => item.id === lead.converted_client_id); if (client) setSelectedClient(client) }}>Open client</Button> : lead.status !== "closed" && <Button size="compact" variant="primary" disabled={saving} onClick={() => void convertLead(lead)}>Convert to client</Button>}</div>
            </Card>)}</div>
          </section>}
          {visibleClients.length ? (
            <div className={styles.clientList}>
              {visibleClients.map((client) => (
                <Card key={client.id} padding="standard" className={styles.clientCard}>
                  <button className={styles.clientOpen} onClick={() => { setSelectedClient(client); setNotice(null); setShowClientForm(false) }}>
                    <span className={styles.clientIdentity}>
                      <strong>{client.company_name || client.client_name}</strong>
                      {client.company_name && <span>{client.client_name}</span>}
                    </span>
                    <span className={styles.clientMeta}>
                      {client.email || client.primary_contact_name || "No contact details"}
                    </span>
                  </button>
                  <div className={styles.clientCardActions}>
                    <span className={`${styles.status} ${client.status === "active" ? styles.statusActive : styles.statusArchived}`}>
                      {client.status}
                    </span>
                    <Button size="compact" variant="quiet" disabled={saving} onClick={() => void setClientStatus(client)}>
                      {client.status === "active" ? "Archive" : "Restore"}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card padding="editorial" className={styles.emptyState}>
              <Heading as="h2" size="3">{search ? "No matching clients" : "Your client list is ready"}</Heading>
              <Text tone="subtle">
                {search
                  ? "Try another name, company or email address."
                  : "Add a client to keep their contacts and working notes in one place."}
              </Text>
              {!search && <Button variant="primary" onClick={startNewClient}>Add first client</Button>}
            </Card>
          )}
        </>
      )}
    </section>
  )
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className={styles.detailItem}>
      <dt>{label}</dt>
      <dd>{value || "—"}</dd>
    </div>
  )
}

function ClientFormView({
  title,
  value,
  saving,
  onChange,
  onCancel,
  onSubmit,
}: {
  title: string
  value: ClientForm
  saving: boolean
  onChange: (value: ClientForm) => void
  onCancel: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const set = (field: keyof ClientForm) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    onChange({ ...value, [field]: event.target.value })
  }

  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <Heading as="h2" size="3">{title}</Heading>
      <div className={styles.formGrid}>
        <Field label="Client name" required>
          <input required maxLength={200} value={value.client_name} onChange={set("client_name")} autoComplete="name" />
        </Field>
        <Field label="Company">
          <input maxLength={200} value={value.company_name} onChange={set("company_name")} autoComplete="organization" />
        </Field>
        <Field label="Primary contact">
          <input maxLength={200} value={value.primary_contact_name} onChange={set("primary_contact_name")} />
        </Field>
        <Field label="Email">
          <input type="email" maxLength={320} value={value.email} onChange={set("email")} autoComplete="email" />
        </Field>
        <Field label="Phone">
          <input type="tel" maxLength={80} value={value.phone} onChange={set("phone")} autoComplete="tel" />
        </Field>
        <Field label="Billing address">
          <input maxLength={500} value={value.billing_address} onChange={set("billing_address")} autoComplete="street-address" />
        </Field>
        <Field label="Working notes" className={styles.fullWidth}>
          <textarea rows={4} maxLength={5000} value={value.notes} onChange={set("notes")} />
        </Field>
      </div>
      <div className={styles.formActions}>
        <Button type="submit" variant="primary" disabled={saving || !value.client_name.trim()}>
          {saving ? "Saving…" : "Save client"}
        </Button>
        <Button variant="quiet" disabled={saving} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}

function ContactFormView({
  value,
  saving,
  onChange,
  onCancel,
  onSubmit,
}: {
  value: ContactForm
  saving: boolean
  onChange: (value: ContactForm) => void
  onCancel: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const set = (field: keyof ContactForm) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    onChange({ ...value, [field]: event.target.value })
  }

  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <div className={styles.formGrid}>
        <Field label="Full name" required>
          <input required maxLength={200} value={value.full_name} onChange={set("full_name")} autoComplete="name" />
        </Field>
        <Field label="Role or title">
          <input maxLength={160} value={value.title} onChange={set("title")} />
        </Field>
        <Field label="Email">
          <input type="email" maxLength={320} value={value.email} onChange={set("email")} autoComplete="email" />
        </Field>
        <Field label="Phone">
          <input type="tel" maxLength={80} value={value.phone} onChange={set("phone")} autoComplete="tel" />
        </Field>
        <Field label="Contact notes" className={styles.fullWidth}>
          <textarea rows={3} maxLength={3000} value={value.notes} onChange={set("notes")} />
        </Field>
      </div>
      <div className={styles.formActions}>
        <Button type="submit" variant="primary" disabled={saving || !value.full_name.trim()}>
          {saving ? "Saving…" : "Save contact"}
        </Button>
        <Button variant="quiet" disabled={saving} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}

function InteractionFormView({
  value,
  saving,
  onChange,
  onCancel,
  onSubmit,
}: {
  value: InteractionForm
  saving: boolean
  onChange: (value: InteractionForm) => void
  onCancel: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const set = (field: keyof InteractionForm) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    onChange({ ...value, [field]: event.target.value } as InteractionForm)
  }

  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <div className={styles.formGrid}>
        <Field label="Type" required>
          <select required value={value.kind} onChange={set("kind")}>
            <option value="note">Note</option>
            <option value="call">Call</option>
            <option value="email">Email</option>
            <option value="meeting">Meeting</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Field label="Date and time" required>
          <input type="datetime-local" required value={value.happened_at} onChange={set("happened_at")} />
        </Field>
        <Field label="Subject" required className={styles.fullWidth}>
          <input required maxLength={240} value={value.subject} onChange={set("subject")} />
        </Field>
        <Field label="Details" className={styles.fullWidth}>
          <textarea rows={3} maxLength={5000} value={value.details} onChange={set("details")} />
        </Field>
      </div>
      <div className={styles.formActions}>
        <Button type="submit" variant="primary" disabled={saving || !value.subject.trim()}>
          {saving ? "Saving…" : "Add to history"}
        </Button>
        <Button variant="quiet" disabled={saving} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}

function Field({
  label,
  required = false,
  className,
  children,
}: {
  label: string
  required?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <label className={`${styles.field} ${className ?? ""}`}>
      <span>{label}{required && <span aria-hidden="true"> *</span>}</span>
      {children}
    </label>
  )
}

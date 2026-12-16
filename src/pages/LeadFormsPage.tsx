import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, Copy, ExternalLink, Eye, Plus, Trash2, X } from "lucide-react";
import {
  crmApi,
  getPublicLeadForm,
  submitPublicLeadForm,
  type ApiLeadForm,
  type ApiLeadFormField,
} from "../api";

const blankField = (): ApiLeadFormField => ({
  id: crypto.randomUUID(),
  label: "Untitled question",
  type: "short",
  required: false,
});
const emptyDraft = (): {
  title: string;
  description: string;
  submitMessage: string;
  fields: ApiLeadFormField[];
} => ({
  title: "Untitled form",
  description: "",
  submitMessage: "Thanks for your response.",
  fields: [
    {
      id: crypto.randomUUID(),
      label: "First name",
      type: "short" as const,
      required: true,
      contactField: "firstName",
    },
    {
      id: crypto.randomUUID(),
      label: "Email address",
      type: "email" as const,
      required: true,
      contactField: "email",
    },
  ],
});

export function LeadFormsPage() {
  const [forms, setForms] = useState<ApiLeadForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<ReturnType<typeof emptyDraft> | null>(
    null,
  );
  const [editing, setEditing] = useState<ApiLeadForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [responses, setResponses] = useState<ApiLeadForm | null>(null);
  const [deleting, setDeleting] = useState<ApiLeadForm | null>(null);
  const [confirmTitle, setConfirmTitle] = useState("");
  const [deletePhrase, setDeletePhrase] = useState("");
  const publicBase = `${window.location.origin}/forms/`;
  const refresh = () => {
    setLoading(true);
    crmApi
      .listLeadForms()
      .then(setForms)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "Could not load forms."),
      )
      .finally(() => setLoading(false));
  };
  useEffect(refresh, []);
  const openNew = () => {
    setEditing(null);
    setDraft(emptyDraft());
  };
  const openEdit = (form: ApiLeadForm) => {
    setEditing(form);
    setDraft({
      title: form.title,
      description: form.description,
      submitMessage: form.submitMessage,
      fields: form.fields,
    });
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError("");
    try {
      const saved = editing
        ? await crmApi.updateLeadForm(editing.id, draft)
        : await crmApi.createLeadForm(draft);
      setDraft(null);
      setNotice(
        editing
          ? "Form updated."
          : "Form created. Public link is ready to share.",
      );
      refresh();
      if (!editing)
        await navigator.clipboard
          ?.writeText(`${publicBase}${saved.slug}`)
          .catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save form.");
    } finally {
      setSaving(false);
    }
  };
  const showResponses = async (form: ApiLeadForm) => {
    try {
      setResponses(await crmApi.getLeadForm(form.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load responses.");
    }
  };
  const copyLink = async (slug: string) => {
    await navigator.clipboard.writeText(`${publicBase}${slug}`);
    setNotice("Public link copied.");
  };
  const toggle = async (form: ApiLeadForm) => {
    try {
      await crmApi.setLeadFormStatus(
        form.id,
        form.status === "active" ? "inactive" : "active",
      );
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update form.");
    }
  };
  const remove = async () => {
    if (
      !deleting ||
      confirmTitle !== deleting.title ||
      deletePhrase !== "DELETE"
    )
      return;
    try {
      await crmApi.deleteLeadForm(deleting.id, confirmTitle);
      setDeleting(null);
      setConfirmTitle("");
      setDeletePhrase("");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete form.");
    }
  };

  return (
    <section className="lead-forms-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">LEAD MANAGEMENT</p>
          <h1>Forms</h1>
          <p className="page-desc">
            Create public forms, collect responses, and turn interested people
            into leads.
          </p>
        </div>
        <button className="btn btn-primary" onClick={openNew}>
          <Plus size={16} /> Create form
        </button>
      </header>
      {error && (
        <div className="lead-alert">
          {error}
          <button onClick={() => setError("")} aria-label="Dismiss">
            <X size={15} />
          </button>
        </div>
      )}
      {notice && (
        <div className="lead-notice">
          <Check size={15} />
          {notice}
          <button onClick={() => setNotice("")} aria-label="Dismiss">
            <X size={15} />
          </button>
        </div>
      )}
      <div className="lead-forms-summary">
        <b>Public lead forms</b>
        <span>{forms.length} forms</span>
        <small>
          Every response requires an email and is saved to Contacts. Map other
          questions to fill in additional contact details.
        </small>
      </div>
      {loading ? (
        <div className="lead-empty">Loading forms</div>
      ) : forms.length === 0 ? (
        <div className="lead-empty">
          <div className="lead-empty-icon">
            <Plus size={22} />
          </div>
          <h2>Create your first form</h2>
          <p>Build a form and share its public link with anyone.</p>
          <button className="btn btn-primary" onClick={openNew}>
            Create form
          </button>
        </div>
      ) : (
        <div className="lead-form-grid">
          {forms.map((form) => (
            <article className="lead-form-card" key={form.id}>
              <div className="lead-form-card-top">
                <div className="lead-form-icon">
                  <span>F</span>
                </div>
                <span className={`lead-status ${form.status}`}>
                  {form.status === "active" ? "Accepting responses" : "Paused"}
                </span>
              </div>
              <h2>{form.title}</h2>
              <p>{form.description || "No description"}</p>
              <div className="lead-form-meta">
                <strong>{form.responseCount}</strong> responses <span>·</span>
                {form.fields.length} questions
              </div>
              <div className="lead-form-link">
                {publicBase}
                {form.slug}
              </div>
              <div className="lead-form-actions">
                <button onClick={() => void copyLink(form.slug)}>
                  <Copy size={14} /> Copy link
                </button>
                <a
                  href={`${publicBase}${form.slug}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={14} /> Preview
                </a>
                <button onClick={() => void showResponses(form)}>
                  <Eye size={14} /> Responses
                </button>
                <button onClick={() => openEdit(form)}>Edit</button>
                <button onClick={() => void toggle(form)}>
                  {form.status === "active" ? "Pause" : "Enable"}
                </button>
                <button
                  className="danger"
                  onClick={() => {
                    setDeleting(form);
                    setConfirmTitle("");
                    setDeletePhrase("");
                  }}
                  aria-label="Delete form"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {draft && (
        <div className="lead-modal-backdrop">
          <form className="lead-builder" onSubmit={save}>
            <header>
              <div>
                <span className="eyebrow">FORM BUILDER</span>
                <h2>{editing ? "Edit form" : "Create a form"}</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDraft(null)}
              >
                <X size={18} />
              </button>
            </header>
            <div className="lead-builder-content">
              <label>
                Form title
                <input
                  required
                  maxLength={200}
                  value={draft.title}
                  onChange={(e) =>
                    setDraft({ ...draft, title: e.target.value })
                  }
                />
              </label>
              <label>
                Description
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) =>
                    setDraft({ ...draft, description: e.target.value })
                  }
                  placeholder="Tell people what this form is for"
                />
              </label>
              <div className="lead-questions-heading">
                <h3>Questions</h3>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      fields: [...draft.fields, blankField()],
                    })
                  }
                >
                  <Plus size={15} /> Add question
                </button>
              </div>
              {draft.fields.map((field, index) => (
                <div className="lead-question" key={field.id}>
                  <div className="lead-question-top">
                    <b>Question {index + 1}</b>
                    {draft.fields.length > 1 && (
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            fields: draft.fields.filter(
                              (f) => f.id !== field.id,
                            ),
                          })
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                  <input
                    aria-label="Question title"
                    value={field.label}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        fields: draft.fields.map((f) =>
                          f.id === field.id
                            ? { ...f, label: e.target.value }
                            : f,
                        ),
                      })
                    }
                  />
                  <div className="lead-question-options">
                    <select
                      aria-label="Answer type"
                      value={field.type}
                      onChange={(e) =>
                        setDraft((current) => {
                          if (!current) return current;
                          const nextType = e.target
                            .value as ApiLeadFormField["type"];
                          const hasOptions = [
                            "select",
                            "radio",
                            "checkbox",
                          ].includes(nextType);
                          return {
                            ...current,
                            fields: current.fields.map((f) =>
                              f.id === field.id
                                ? {
                                    ...f,
                                    type: nextType,
                                    options: hasOptions
                                      ? f.options?.length
                                        ? f.options
                                        : ["Option 1"]
                                      : undefined,
                                    contactField:
                                      f.contactField === "email" &&
                                      nextType !== "email"
                                        ? undefined
                                        : f.contactField,
                                  }
                                : f,
                            ),
                          };
                        })
                      }
                    >
                      <option value="short">Short answer</option>
                      <option value="paragraph">Paragraph</option>
                      <option value="email" disabled={field.type !== "email"}>
                        Email (use an Email question)
                      </option>
                      <option value="number">Number</option>
                      <option value="date">Date</option>
                      <option value="radio">Multiple choice</option>
                      <option value="select">Dropdown</option>
                      <option value="checkbox">Checkboxes</option>
                    </select>
                    <label className="required-toggle">
                      <input
                        type="checkbox"
                        checked={field.required}
                        disabled={field.contactField === "email"}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            fields: draft.fields.map((f) =>
                              f.id === field.id
                                ? { ...f, required: e.target.checked }
                                : f,
                            ),
                          })
                        }
                      />{" "}
                      Required
                    </label>
                  </div>
                  {["radio", "select", "checkbox"].includes(field.type) && (
                    <label>
                      Options (one per line)
                      <textarea
                        rows={3}
                        value={(field.options ?? []).join("\n")}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            fields: draft.fields.map((f) =>
                              f.id === field.id
                                ? { ...f, options: e.target.value.split("\n") }
                                : f,
                            ),
                          })
                        }
                      />
                    </label>
                  )}
                  <label>
                    Save answer to contact field
                    <select
                      value={field.contactField ?? ""}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          fields: draft.fields.map((f) =>
                            f.id === field.id
                              ? {
                                  ...f,
                                  required:
                                    e.target.value === "email"
                                      ? true
                                      : f.required,
                                  contactField: e.target.value || undefined,
                                }
                              : f,
                          ),
                        })
                      }
                    >
                      <option value="">Do not map</option>
                      <option value="firstName">First name</option>
                      <option value="lastName">Last name</option>
                      <option value="email" disabled={field.type !== "email"}>
                        Email (use an Email question)
                      </option>
                      <option value="phone">Phone</option>
                      <option value="organization">Organization</option>
                    </select>
                  </label>
                </div>
              ))}
              <label>
                Thank you message
                <input
                  value={draft.submitMessage}
                  onChange={(e) =>
                    setDraft({ ...draft, submitMessage: e.target.value })
                  }
                />
              </label>
            </div>
            <footer>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDraft(null)}
              >
                Cancel
              </button>
              <button className="btn btn-primary" disabled={saving}>
                {saving ? "Saving" : editing ? "Save changes" : "Create form"}
              </button>
            </footer>
          </form>
        </div>
      )}
      {responses && (
        <div className="lead-modal-backdrop">
          <section className="lead-response-dialog">
            <header>
              <div>
                <span className="eyebrow">FORM RESPONSES</span>
                <h2>{responses.title}</h2>
              </div>
              <button className="icon-btn" onClick={() => setResponses(null)}>
                <X size={18} />
              </button>
            </header>
            <div className="lead-responses-list">
              {responses.responses?.length ? (
                responses.responses.map((response) => (
                  <article key={response.id}>
                    <time>
                      {new Date(response.submittedAt).toLocaleString()}
                    </time>
                    {responses.fields.map((field) => (
                      <p key={field.id}>
                        <b>{field.label}</b>
                        <span>{answerText(response.answers[field.id])}</span>
                      </p>
                    ))}
                  </article>
                ))
              ) : (
                <p>No responses yet.</p>
              )}
            </div>
          </section>
        </div>
      )}
      {deleting && (
        <div className="lead-modal-backdrop">
          <section className="lead-delete-dialog">
            <h2>Delete {deleting.title}?</h2>
            <p>
              This permanently deletes the form and all {deleting.responseCount}{" "}
              responses. This cannot be undone.
            </p>
            <label>
              Type the exact form title
              <input
                value={confirmTitle}
                onChange={(e) => setConfirmTitle(e.target.value)}
              />
            </label>
            <label>
              Type DELETE to confirm
              <input
                value={deletePhrase}
                onChange={(e) => setDeletePhrase(e.target.value)}
              />
            </label>
            <footer>
              <button
                className="btn btn-secondary"
                onClick={() => setDeleting(null)}
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                disabled={
                  confirmTitle !== deleting.title || deletePhrase !== "DELETE"
                }
                onClick={() => void remove()}
              >
                Delete form and responses
              </button>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}

export function PublicLeadFormPage({ slug }: { slug: string }) {
  const [form, setForm] = useState<Awaited<
    ReturnType<typeof getPublicLeadForm>
  > | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    getPublicLeadForm(slug)
      .then(setForm)
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Could not load this form."),
      )
      .finally(() => setLoading(false));
  }, [slug]);
  const titleInitial = useMemo(
    () => form?.title.slice(0, 1).toUpperCase() ?? "C",
    [form],
  );
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setSubmitting(true);
    setError("");
    try {
      const result = await submitPublicLeadForm(slug, answers);
      setSubmitted(result.message);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not submit your response.",
      );
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <main className="public-form-shell">
      <div className="public-form-wrap">
        {loading ? (
          <div className="public-form-card">Loading form</div>
        ) : error && !form ? (
          <div className="public-form-card">
            <h1>Form unavailable</h1>
            <p>{error}</p>
          </div>
        ) : (
          form && (
            <>
              <div className="public-form-accent" />
              <header className="public-form-card public-form-heading">
                <div className="public-brand">
                  <span>{titleInitial}</span> Cephas People
                </div>
                <h1>{form.title}</h1>
                {form.description && <p>{form.description}</p>}
              </header>
              {submitted ? (
                <div className="public-form-card public-thanks">
                  <div className="lead-empty-icon">
                    <Check size={22} />
                  </div>
                  <h2>Response recorded</h2>
                  <p>{submitted}</p>
                </div>
              ) : (
                <form className="public-form-body" onSubmit={submit}>
                  {form.fields.map((field) => (
                    <PublicQuestion
                      key={field.id}
                      field={field}
                      value={answers[field.id]}
                      onChange={(value) =>
                        setAnswers({ ...answers, [field.id]: value })
                      }
                    />
                  ))}
                  {error && <p className="public-form-error">{error}</p>}
                  <button className="btn btn-primary" disabled={submitting}>
                    {submitting ? "Submitting" : "Submit"}
                  </button>
                  <small className="public-form-foot">
                    Your response will be securely sent to the form owner.
                  </small>
                </form>
              )}
            </>
          )
        )}
        <footer className="public-form-footer">Cephas People Forms</footer>
      </div>
    </main>
  );
}
function PublicQuestion({
  field,
  value,
  onChange,
}: {
  field: ApiLeadFormField;
  value?: string | string[];
  onChange: (value: string | string[]) => void;
}) {
  const multi = field.type === "checkbox";
  return (
    <fieldset className="public-question">
      <legend>
        {field.label}
        {field.required && <em> *</em>}
      </legend>
      {["radio", "select", "checkbox"].includes(field.type) ? (
        field.type === "select" ? (
          <select
            required={field.required}
            value={typeof value === "string" ? value : ""}
            onChange={(e) => onChange(e.target.value)}
          >
            <option value="">Choose</option>
            {(field.options ?? []).map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : (
          <div className="public-options">
            {(field.options ?? []).map((option) => (
              <label key={option}>
                <input
                  type={multi ? "checkbox" : "radio"}
                  name={field.id}
                  checked={
                    multi
                      ? Array.isArray(value) && value.includes(option)
                      : value === option
                  }
                  onChange={(e) =>
                    onChange(
                      multi
                        ? e.target.checked
                          ? [...(Array.isArray(value) ? value : []), option]
                          : (Array.isArray(value) ? value : []).filter(
                              (x) => x !== option,
                            )
                        : option,
                    )
                  }
                />
                {option}
              </label>
            ))}
          </div>
        )
      ) : field.type === "paragraph" ? (
        <textarea
          required={field.required}
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          rows={4}
        />
      ) : (
        <input
          type={
            (
              {
                short: "text",
                paragraph: "text",
                email: "email",
                number: "number",
                date: "date",
                select: "text",
                radio: "text",
                checkbox: "text",
              } as Record<ApiLeadFormField["type"], string>
            )[field.type] ?? "text"
          }
          required={field.required}
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </fieldset>
  );
}

function answerText(value: string | string[] | undefined) {
  return Array.isArray(value) ? value.join(", ") : value || "";
}

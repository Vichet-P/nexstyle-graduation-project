import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { FiEdit2, FiEye, FiEyeOff, FiPlus, FiRefreshCcw, FiTrash2 } from "react-icons/fi";
import { homepageContentApi } from "../../api/homepageContentApi";
import { uploadApi } from "../../api/uploadApi";
import { orderDate } from "../../utils/orderPresentation";
import HomepageContentEditor, { ContentPhoto } from "../../components/admin/homepage/HomepageContentEditor";
import { fieldErrors, orderedContent, safePhotoUrl, sections, statuses } from "../../components/admin/homepage/homepageContentPresentation";
import "./admin-homepage.css";

const initialList = { rows: null, revision: -1, failed: false };

function ContentRow({ content, busy, locked, onEdit, onAction }) {
  const visibilityAction = content.isActive ? "Hide" : "Enable";
  const publicationTone = content.status === "PUBLISHED" ? "success" : content.status === "DRAFT" ? "warning" : "";
  const working = busy?.id === content.id && busy.kind !== "save";

  return (
    <tr>
      <th scope="row">
        <div className="nx-home-identity">
          <div className="nx-home-thumb"><ContentPhoto src={safePhotoUrl(content.imageUrl)} /></div>
          <div>
            <strong>{content.title}</strong>
            {content.eyebrow && <p className="nx-home-muted">{content.eyebrow}</p>}
          </div>
        </div>
      </th>
      <td>
        <span className={`nx-admin-status${publicationTone ? ` nx-admin-status--${publicationTone}` : ""}`}>
          {statuses[content.status] ?? content.status}
        </span>
        <p className="nx-home-muted">{content.isActive ? "Enabled" : "Hidden"}</p>
      </td>
      <td>{content.ctaLink || <span className="nx-home-muted">None</span>}</td>
      <td>{content.displayOrder}</td>
      <td className="nx-home-schedule">
        {content.startAt && <p>Starts {orderDate(content.startAt)}</p>}
        {content.endAt && <p>Ends {orderDate(content.endAt)}</p>}
        {!content.startAt && !content.endAt && <span className="nx-home-muted">No schedule</span>}
      </td>
      <td>
        <div className="nx-home-actions">
          <button type="button" className="nx-admin-icon-button nx-home-icon" disabled={locked}
            aria-label={`Edit ${content.title}`} title="Edit content"
            onClick={(event) => onEdit(content, event.currentTarget)}><FiEdit2 aria-hidden="true" /></button>
          <button type="button" className="nx-admin-icon-button nx-home-icon" disabled={locked}
            aria-label={`${visibilityAction} ${content.title}`} title={`${visibilityAction} content`}
            onClick={() => onAction("visibility", content)}>
            {content.isActive ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
          </button>
          <button type="button" className="nx-admin-icon-button nx-home-icon nx-home-danger" disabled={locked}
            aria-label={`Delete ${content.title}`} title="Delete content"
            onClick={() => onAction("delete", content)}><FiTrash2 aria-hidden="true" /></button>
        </div>
        {working && <p className="nx-home-muted" role="status">{busy.kind === "delete" ? "Deleting…" : "Updating…"}</p>}
      </td>
    </tr>
  );
}

export default function HomepageContentManagement() {
  const [list, setList] = useState(initialList);
  const [revision, setRevision] = useState(0);
  const [type, setType] = useState("");
  const [editor, setEditor] = useState(null);
  const [busy, setBusy] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const heading = useRef(null);
  const lock = useRef(false);
  const uploaded = useRef(null);

  useEffect(() => {
    let ignore = false;
    homepageContentApi.getAdminContent().then((data) => {
      if (ignore) return;
      if (!data?.success || !Array.isArray(data.contents)) throw new Error("Invalid homepage response");
      setList({ rows: orderedContent(data.contents), revision, failed: false });
    }).catch(() => {
      if (!ignore) setList((previous) => ({ ...previous, revision, failed: true }));
    });
    return () => { ignore = true; };
  }, [revision]);

  const loading = list.revision !== revision;
  const visible = (list.rows ?? []).filter((item) => !type || item.section === type);
  const groups = Object.entries(Object.groupBy(visible, (item) => item.section));
  const locked = loading || Boolean(busy);

  function refresh() {
    setRevision((value) => value + 1);
  }

  function openEditor(content, trigger) {
    uploaded.current = null;
    setEditor({ content, trigger });
  }

  function replaceContent(content) {
    setList((previous) => {
      if (!previous.rows) return previous;
      return { ...previous, rows: orderedContent([...previous.rows.filter((item) => item.id !== content.id), content]) };
    });
  }

  async function saveContent(payload, file) {
    if (lock.current || loading) return;
    lock.current = true;
    setFeedback(null);
    const id = editor.content?.id;
    let stage = "Uploading photograph…";
    try {
      let imageUrl = payload.imageUrl;
      if (file) {
        setBusy({ kind: "save", id, stage });
        if (uploaded.current?.file === file) {
          imageUrl = uploaded.current.url;
        } else {
          const upload = await uploadApi.uploadSingleImage({ folder: "homepage", file });
          if (!upload?.success || !upload.imageUrl) throw new Error("Invalid upload response");
          imageUrl = upload.imageUrl;
          uploaded.current = { file, url: imageUrl };
        }
      }
      stage = "Saving content…";
      setBusy({ kind: "save", id, stage });
      const body = { ...payload, imageUrl };
      const response = id ? await homepageContentApi.updateContent(id, body) : await homepageContentApi.createContent(body);
      if (!response?.success || !response.content?.id || (id && response.content.id !== id)) {
        throw new Error("Invalid homepage save response");
      }
      replaceContent(response.content);
      setFeedback({ message: id ? "Homepage content updated." : "Homepage content created." });
      setEditor(null);
      refresh();
    } catch (error) {
      if (stage === "Uploading photograph…") {
        return { message: "Could not upload the photograph. Check the file and try again. Your draft is still here." };
      }
      const fields = Object.fromEntries(Object.entries(fieldErrors).filter(([name]) => error.response?.data?.errors?.[name]));
      const message = Object.keys(fields).length ? "Check the highlighted fields and try again."
        : error.response?.status === 404 ? "This block no longer exists."
          : id ? "Could not update the block. Your changes are still here."
            : "Could not confirm that the block was created. Your entries are still here.";
      return { message, fields };
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  async function runAction(kind, content) {
    if (lock.current || loading) return;
    const deleting = kind === "delete";
    if (deleting && !window.confirm(`Delete “${content.title}” from the homepage content list?`)) return;
    lock.current = true;
    setBusy({ id: content.id, kind });
    setFeedback(null);
    try {
      const isActive = !content.isActive;
      const response = deleting
        ? await homepageContentApi.deleteContent(content.id)
        : await homepageContentApi.updateContent(content.id, { isActive });
      if (!response?.success || (!deleting && (response.content?.id !== content.id || response.content.isActive !== isActive))) {
        throw new Error("Unconfirmed content change");
      }
      if (deleting) {
        setList((previous) => ({ ...previous, rows: previous.rows.filter((item) => item.id !== content.id) }));
      } else {
        replaceContent(response.content);
      }
      setFeedback({ message: deleting ? "Homepage content deleted." : isActive ? "Content enabled." : "Content hidden." });
      refresh();
    } catch (error) {
      const message = error.response?.status === 404 ? "This block no longer exists. Refresh the list."
        : deleting ? "Could not delete the block. It is still shown in the list." : "Could not change visibility.";
      setFeedback({ message, failed: true });
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  return (
    <div className="nx-admin-homepage">
      <header className="nx-home-header">
        <div>
          <h1 className="nx-admin-page-title" ref={heading} tabIndex={-1}>Homepage Content</h1>
          <p>Manage banners and cards on the storefront homepage.</p>
        </div>
        <div className="nx-admin-toolbar">
          <Link to="/" className="nx-admin-button nx-home-secondary">View Store</Link>
          <button type="button" className="nx-admin-button nx-home-secondary" onClick={refresh} disabled={locked}>
            <FiRefreshCcw aria-hidden="true" /> Refresh
          </button>
          <button type="button" className="nx-admin-button nx-admin-button--primary" disabled={locked}
            onClick={(event) => openEditor(null, event.currentTarget)}><FiPlus aria-hidden="true" /> Add Content</button>
        </div>
      </header>

      <section className="nx-admin-panel nx-home-panel" aria-labelledby="nx-home-blocks">
        <div className="nx-home-controls">
          <div>
            <h2 className="nx-admin-section-title" id="nx-home-blocks">Content blocks</h2>
            {list.rows && <p className="nx-home-muted" aria-live="polite">
              {type ? `${visible.length} of ` : ""}{list.rows.length} {list.rows.length === 1 ? "block" : "blocks"} · Display order within each type
            </p>}
          </div>
          <div className="nx-home-field">
            <label htmlFor="nx-home-filter">Content type</label>
            <select id="nx-home-filter" className="nx-admin-control" value={type} onChange={(event) => setType(event.target.value)}>
              <option value="">All types</option>
              {Object.entries(sections).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </div>
        {feedback && <p className="nx-home-notice" data-tone={feedback.failed ? "error" : "success"}
          role={feedback.failed ? "alert" : "status"}>{feedback.message}</p>}
        {loading && <p className="nx-home-notice" role="status">{list.rows ? "Refreshing homepage content…" : "Loading homepage content…"}</p>}
        {!loading && list.failed && (
          <div className="nx-home-notice" data-tone="error">
            <p role="alert">{list.rows ? "Could not refresh homepage content. Showing the last available list." : "Could not load homepage content."}</p>
            <button type="button" className="nx-admin-button nx-home-secondary" onClick={refresh}>Retry</button>
          </div>
        )}
        {visible.length > 0 && (
          <>
            <p className="nx-home-scroll-hint">Scroll the table to see all columns and actions.</p>
            <div className="nx-admin-table-scroll nx-home-scroll" role="region" aria-label="Homepage content table" tabIndex={0}>
              <table className="nx-admin-table">
                <thead><tr>
                  {["Content", "Status & visibility", "Destination", "Order", "Schedule", "Actions"].map((column) => (
                    <th key={column} scope="col">{column}</th>
                  ))}
                </tr></thead>
                {groups.map(([section, rows]) => (
                  <tbody key={section}>
                    <tr className="nx-home-group"><th scope="rowgroup" colSpan={6}>{sections[section] ?? section} <span>{rows.length}</span></th></tr>
                    {rows.map((content) => (
                      <ContentRow key={content.id} content={content} busy={busy} locked={locked}
                        onEdit={openEditor} onAction={runAction} />
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          </>
        )}
        {!loading && !list.failed && list.rows && visible.length === 0 && (
          <div className="nx-admin-state nx-home-empty">
            <h3>{list.rows.length ? "No matching content" : "No homepage content yet"}</h3>
            <p>{list.rows.length ? "Select another content type to see more blocks." : "Add a banner or card to start managing your homepage."}</p>
            {list.rows.length > 0 && <button type="button" className="nx-admin-button nx-home-secondary" onClick={() => setType("")}>Clear filter</button>}
          </div>
        )}
      </section>
      {editor && <HomepageContentEditor content={editor.content} trigger={editor.trigger} fallback={heading}
        stage={busy?.stage} onClose={() => setEditor(null)} onSave={saveContent} />}
    </div>
  );
}

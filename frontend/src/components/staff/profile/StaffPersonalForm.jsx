import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { accessDenied } from "./useStaffProfile";

const fields = [
  ["name", "Full name", "name", "text"], ["phone", "Phone number", "tel", "tel"],
  ["address", "Address", "street-address", "textarea"],
];
const draftFrom = profile => Object.fromEntries(fields.map(([key]) => [key, profile[key] ?? ""]));
const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const maxImageSize = 5 * 1024 * 1024;

function isPhotoUrl(value) {
  try { new URL(value); return true; }
  catch { return false; }
}

function Avatar({ src, name }) {
  const [broken, setBroken] = useState(false);
  const initials = name?.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase() || "S";
  return <div className="stp-avatar">
    {src && !broken ? <img src={src} alt="Profile photograph" onError={() => setBroken(true)} />
      : <span role="img" aria-label="Profile initials">{initials}</span>}
  </div>;
}

export default function StaffPersonalForm({ workspace }) {
  const { profile, pending, save, passwordChanged } = workspace;
  const [draft, setDraft] = useState(() => draftFrom(profile));
  const [photo, setPhoto] = useState(null);
  const [avatarUrl, setAvatarUrl] = useState(undefined);
  const [checking, setChecking] = useState(false);
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const input = useRef(null);
  const currentSelection = useRef(null);
  const activePreview = useRef(null);
  const locked = useRef(false);
  const busy = Boolean(pending) || checking || passwordChanged;

  useEffect(() => () => {
    currentSelection.current = null;
    if (activePreview.current) URL.revokeObjectURL(activePreview.current);
  }, []);

  function setPhotoError(message) {
    setErrors(previous => ({ ...previous, avatar: message }));
  }

  function clearPreview() {
    if (activePreview.current) URL.revokeObjectURL(activePreview.current);
    activePreview.current = null;
    setPhoto(null);
  }

  async function choosePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy || locked.current) return;
    setFeedback(null);
    if (!/\.(jpe?g|png|webp)$/i.test(file.name) || !imageTypes.includes(file.type)) {
      setPhotoError("Choose a JPEG, PNG or WebP photograph.");
      return;
    }
    if (!file.size || file.size > maxImageSize) {
      setPhotoError("Choose a non-empty image no larger than 5 MB.");
      return;
    }
    const selection = Symbol();
    currentSelection.current = selection;
    setChecking(true);
    setPhotoError("");
    const preview = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = preview;
      await image.decode();
      if (currentSelection.current !== selection) {
        URL.revokeObjectURL(preview);
        return;
      }
      clearPreview();
      activePreview.current = preview;
      setPhoto({ file, preview });
      setAvatarUrl(undefined);
    } catch {
      URL.revokeObjectURL(preview);
      if (currentSelection.current === selection) setPhotoError("This image could not be opened.");
    } finally {
      if (currentSelection.current === selection) {
        currentSelection.current = null;
        setChecking(false);
      }
    }
  }

  function editPhotoUrl(value) {
    clearPreview();
    setAvatarUrl(value);
    setPhotoError("");
    setFeedback(null);
  }

  function edit(event) {
    const { name, value } = event.target;
    setDraft(previous => ({ ...previous, [name]: value }));
    setErrors(previous => ({ ...previous, [name]: "" }));
    setFeedback(null);
  }

  const changes = Object.fromEntries(fields.flatMap(([key]) => {
    const value = draft[key].trim();
    return value === (profile[key] ?? "") ? [] : [[key, value]];
  }));
  if (avatarUrl !== undefined && avatarUrl.trim() !== (profile.avatar ?? "")) changes.avatar = avatarUrl.trim() || null;
  const dirty = Boolean(photo || Object.keys(changes).length);

  async function submit(event) {
    event.preventDefault();
    if (busy || locked.current || !dirty) return;
    const validation = {};
    if (changes.name !== undefined && changes.name.length < 2) validation.name = "Enter at least 2 characters for your name.";
    if (changes.phone && changes.phone.length < 6) validation.phone = "Enter at least 6 characters for your phone number.";
    if (changes.address && changes.address.length < 3) validation.address = "Enter at least 3 characters for your address.";
    if (changes.avatar && !isPhotoUrl(changes.avatar)) validation.avatar = "Enter a valid photo URL.";
    if (Object.keys(validation).length) {
      setErrors(validation);
      setFeedback({ error: true, text: "Review the highlighted fields." });
      event.currentTarget.elements.namedItem(Object.keys(validation)[0])?.focus();
      return;
    }
    locked.current = true;
    setErrors({});
    setFeedback(null);
    try {
      const next = await save(changes, photo?.file);
      if (!next) return;
      setDraft(draftFrom(next));
      clearPreview();
      setAvatarUrl(undefined);
      setFeedback({ text: "Profile changes saved." });
    } catch (error) {
      if (accessDenied(error)) return;
      const validationErrors = error.response?.data?.errors;
      if (validationErrors) {
        const messages = {
          name: "Check the full name.", phone: "Check the phone number.",
          address: "Check the address.", avatar: "Check the photograph or photo URL.",
        };
        setErrors(Object.fromEntries(Object.keys(messages).filter(key => validationErrors[key]).map(key => [key, messages[key]])));
      }
      setFeedback({ error: true, text: error.cause ? "Could not upload the photograph. Your draft was kept."
        : "Could not save your profile. Your draft was kept." });
    } finally {
      locked.current = false;
    }
  }

  const photoSrc = photo?.preview || (avatarUrl === "" ? "" : profile.avatar);
  return <section className="stp-panel" aria-labelledby="stp-personal">
    <header><h2 id="stp-personal">Personal information</h2>
      <p className="stp-muted">Update your name, contact details and profile photo.</p></header>
    <form className="stp-form" aria-label="Personal information" onSubmit={submit} noValidate aria-busy={pending === "profile"}>
      <fieldset className="stp-fieldset" disabled={busy}>
        <legend className="sr-only">Editable profile details</legend>
        <div className="stp-photo">
          <Avatar key={photoSrc || "initials"} src={photoSrc} name={profile.name} />
          <div className="stp-photo-info">
            <h3>Profile photo</h3>
            <p id="stp-photo-hint" className="stp-muted">JPEG, PNG or WebP up to 5 MB. Your photo updates when you save.</p>
            <div className="stp-actions">
              <button type="button" className="nxs-action" aria-describedby="stp-photo-hint"
                onClick={() => input.current?.click()}><Camera size={16} aria-hidden="true" /> Choose photo</button>
              {(photoSrc || avatarUrl) && <button type="button" className="nxs-action" onClick={() => editPhotoUrl("")}>Remove photo</button>}
            </div>
            <input ref={input} type="file" hidden aria-label="Profile photograph file" accept={imageTypes.join(",")} onChange={choosePhoto} />
            <details open={Boolean(errors.avatar && avatarUrl)}>
              <summary>Use a photo URL</summary>
              <label htmlFor="stp-avatar">Photo URL</label>
              <input className="stp-control" id="stp-avatar" name="avatar" type="url"
                value={avatarUrl ?? (photo ? "" : profile.avatar ?? "")}
                onChange={event => editPhotoUrl(event.target.value)} aria-invalid={Boolean(errors.avatar)}
                aria-describedby={errors.avatar ? "stp-avatar-error" : undefined} />
            </details>
            {checking && <p role="status">Checking photograph…</p>}
            {photo && <p role="status">Photo selected. Save changes to upload it.</p>}
            {errors.avatar && <p id="stp-avatar-error" className="stp-error-text" role="alert">{errors.avatar}</p>}
          </div>
        </div>
        <div className="stp-fields">
          <div className="stp-field">
            <label htmlFor="stp-email">Email address</label>
            <input id="stp-email" className="stp-control" type="email" autoComplete="username" value={profile.email ?? ""} readOnly
              aria-describedby="stp-email-hint" />
            <p id="stp-email-hint" className="stp-muted">Your sign-in email is read-only.</p>
          </div>
          {fields.map(([name, label, autoComplete, type]) => {
            const Control = type === "textarea" ? "textarea" : "input";
            return <div className={name === "address" ? "stp-field stp-full" : "stp-field"} key={name}>
              <label htmlFor={`stp-${name}`}>{label}</label>
              <Control id={`stp-${name}`} name={name} className="stp-control" type={type === "textarea" ? undefined : type}
                rows={type === "textarea" ? 2 : undefined} autoComplete={autoComplete} value={draft[name]} onChange={edit}
                required={name === "name"} aria-invalid={Boolean(errors[name])}
                aria-describedby={errors[name] ? `stp-${name}-error` : undefined} />
              {errors[name] && <p className="stp-error-text" id={`stp-${name}-error`}>{errors[name]}</p>}
            </div>;
          })}
        </div>
      </fieldset>
      {feedback && <p className={`stp-notice ${feedback.error ? "stp-error" : "stp-success"}`}
        role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
      <button className="nxs-action stp-primary" type="submit" disabled={busy || !dirty}>
        {pending === "profile" ? "Saving changes…" : "Save changes"}
      </button>
    </form>
  </section>;
}

import { useEffect, useRef, useState } from "react";
import { FiCamera, FiCheck, FiUser } from "react-icons/fi";
import AccountLayout from "../../components/account/AccountLayout";
import { userApi } from "../../api/userApi";
import { uploadApi } from "../../api/uploadApi";
import { useAuth } from "../../hooks";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const createProfileData = (profile = {}) => ({
  name: profile.name || "", email: profile.email || "",
  phone: profile.phone || "", address: profile.address || "", avatar: profile.avatar || "",
});
const editableFields = profile => ({ name: profile.name, phone: profile.phone, address: profile.address });

function ProfileField({ label, name, error, hint, multiline, ...props }) {
  const Control = multiline ? "textarea" : "input";
  return (
    <div className={`sf-profile-field${multiline ? " sf-profile-field--wide" : ""}`}>
      <label htmlFor={`profile-${name}`}>{label}</label>
      <Control {...props} id={`profile-${name}`} name={name} className="sf-form-control"
        aria-invalid={error ? "true" : undefined}
        aria-describedby={[hint && `profile-${name}-hint`, error && `profile-${name}-error`].filter(Boolean).join(" ") || undefined} />
      {hint && <p className="sf-profile-hint" id={`profile-${name}-hint`}>{hint}</p>}
      {error && <p className="sf-profile-error" id={`profile-${name}-error`}>{error}</p>}
    </div>
  );
}

export default function Profile() {
  const { user, setUser, fetchCurrentUser } = useAuth();
  const fileInput = useRef(null);
  const formElement = useRef(null);
  const saving = useRef(false);
  const selectionVersion = useRef(0);
  const checkingPhoto = useRef(false);
  const uploadedPhoto = useRef(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [originalProfile, setOriginalProfile] = useState(() => createProfileData(user));
  const [form, setForm] = useState(() => editableFields(createProfileData(user)));
  const [avatarPreview, setAvatarPreview] = useState(user?.avatar || "");
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [objectUrl, setObjectUrl] = useState("");
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let ignore = false;
    userApi.getProfile().then(data => {
      if (ignore) return;
      if (!data?.profile) throw new Error("Your profile could not be loaded.");
      const profile = createProfileData(data.profile);
      setOriginalProfile(profile);
      setForm(editableFields(profile));
      setAvatarPreview(profile.avatar);
      setAvatarFailed(false);
      setLoadError("");
    }).catch(error => {
      if (!ignore) setLoadError(error.response?.data?.message || "Your profile could not be loaded. Please try again.");
    }).finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [loadAttempt]);

  useEffect(() => () => { if (objectUrl) URL.revokeObjectURL(objectUrl); }, [objectUrl]);
  useEffect(() => () => { selectionVersion.current += 1; }, []);

  const onChange = event => {
    const { name, value } = event.target;
    setForm(current => ({ ...current, [name]: value }));
    setErrors(current => ({ ...current, [name]: undefined }));
    setFeedback(null);
  };

  const handlePhotoChange = async event => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || saving.current) return;
    const version = ++selectionVersion.current;
    uploadedPhoto.current = null;
    setFeedback(null);
    setErrors(current => ({ ...current, avatar: undefined }));
    if (!/\.(jpe?g|png|webp)$/i.test(file.name) || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setErrors(current => ({ ...current, avatar: "Choose a JPEG, PNG or WebP photograph." }));
      return;
    }
    if (!file.size || file.size > MAX_IMAGE_SIZE) {
      setErrors(current => ({ ...current, avatar: "Choose a non-empty image no larger than 5 MB." }));
      return;
    }
    checkingPhoto.current = true;
    setDecoding(true);
    const preview = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = preview;
      await image.decode();
      if (version !== selectionVersion.current) { URL.revokeObjectURL(preview); return; }
      setObjectUrl(preview);
      setSelectedFile(file);
      setAvatarPreview(preview);
      setAvatarFailed(false);
      setAvatarRemoved(false);
    } catch {
      URL.revokeObjectURL(preview);
      if (version === selectionVersion.current) setErrors(current => ({ ...current, avatar: "This image could not be opened. Please choose another photograph." }));
    } finally {
      if (version === selectionVersion.current) {
        checkingPhoto.current = false;
        setDecoding(false);
      }
    }
  };

  const removePhoto = () => {
    if (saving.current || checkingPhoto.current) return;
    setObjectUrl("");
    setSelectedFile(null);
    setAvatarPreview("");
    setAvatarFailed(false);
    setAvatarRemoved(true);
    uploadedPhoto.current = null;
    setErrors(current => ({ ...current, avatar: undefined }));
    setFeedback(null);
  };

  const onSubmit = async event => {
    event.preventDefault();
    if (saving.current || checkingPhoto.current) return;
    const payload = {};
    const validation = {};
    for (const name of ["name", "phone", "address"]) {
      const value = form[name].trim();
      if (value !== originalProfile[name]) payload[name] = value;
    }
    // Mirror the existing profile API, including optional phone/address fields.
    if (payload.name !== undefined && payload.name.length < 2) validation.name = "Name must be at least 2 characters.";
    if (payload.phone && payload.phone.length < 6) validation.phone = "Phone number must be at least 6 characters.";
    if (payload.address && payload.address.length < 3) validation.address = "Address must be at least 3 characters.";
    setErrors(validation);
    if (Object.keys(validation).length) {
      setFeedback({ type: "error", message: "Please check the highlighted details." });
      formElement.current?.elements.namedItem(Object.keys(validation)[0])?.focus();
      return;
    }
    const photoChanged = selectedFile || (avatarRemoved && originalProfile.avatar);
    if (!Object.keys(payload).length && !photoChanged) {
      setFeedback({ type: "info", message: "No changes to save yet." });
      return;
    }
    saving.current = true;
    setSubmitting(true);
    setFeedback(null);
    try {
      if (selectedFile) {
        // A manual retry after a failed profile save can reuse its completed upload.
        if (uploadedPhoto.current?.file !== selectedFile) {
          const result = await uploadApi.uploadSingleImage({ folder: "profiles", file: selectedFile });
          if (!result?.imageUrl) throw new Error("The photograph upload could not be confirmed. Please try again.");
          uploadedPhoto.current = { file: selectedFile, url: result.imageUrl };
        }
        payload.avatar = uploadedPhoto.current.url;
      } else if (avatarRemoved && originalProfile.avatar) payload.avatar = null;
      const data = await userApi.updateProfile(payload);
      if (!data?.profile) throw new Error("The save could not be confirmed. Please check your profile before trying again.");
      const profile = createProfileData(data.profile);
      setOriginalProfile(profile);
      setForm(editableFields(profile));
      setAvatarPreview(profile.avatar);
      setAvatarFailed(false);
      setObjectUrl("");
      setSelectedFile(null);
      setAvatarRemoved(false);
      uploadedPhoto.current = null;
      setUser(current => ({ ...current, ...data.profile }));
      await fetchCurrentUser();
      setFeedback({ type: "success", message: "Your profile has been updated." });
    } catch (error) {
      const fieldErrors = error.response?.data?.errors || {};
      setErrors(fieldErrors);
      setFeedback({ type: "error", message: fieldErrors.name || fieldErrors.phone || fieldErrors.address || fieldErrors.avatar || error.response?.data?.message || error.message || "Your changes could not be saved. Please try again." });
    } finally {
      saving.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AccountLayout section="My Profile">
      <header className="sf-profile-heading">
        <p className="sf-eyebrow">My Profile</p>
        <h2>Personal information</h2>
        <p>Keep your contact details up to date for your next order.</p>
      </header>
      {loading ? <div className="sf-profile-loading" role="status" aria-label="Loading profile">
        <span>Loading your profile…</span>
        <div aria-hidden="true"><i /><i /><i /></div>
      </div> : loadError ? <div className="sf-profile-load-error">
        <p role="alert">{loadError}</p>
        <button type="button" className="sf-button sf-button--secondary" onClick={() => { setLoading(true); setLoadAttempt(value => value + 1); }}>Try again</button>
      </div> : <form ref={formElement} onSubmit={onSubmit} noValidate className="sf-profile-form" aria-label="Personal information" aria-busy={submitting}>
        <fieldset disabled={submitting || decoding}>
          <legend className="sr-only">Profile details</legend>
          <div className="sf-profile-photo">
            <div className="sf-profile-avatar">
              {avatarPreview && !avatarFailed ? <img src={avatarPreview} alt="Profile photograph" onError={() => setAvatarFailed(true)} /> :
                <span role="img" aria-label="No profile photograph"><FiUser aria-hidden="true" /></span>}
            </div>
            <div className="sf-profile-photo-copy">
              <h3>Profile photograph</h3>
              <p className="sf-profile-hint" id="profile-photo-hint">JPEG, PNG or WebP, up to 5 MB. Your photo is updated when you save.</p>
              <div className="sf-profile-photo-actions">
                <button type="button" className="sf-button sf-button--secondary" aria-describedby="profile-photo-hint" onClick={() => fileInput.current?.click()}><FiCamera aria-hidden="true" />Choose Photo</button>
                {avatarPreview && <button type="button" className="sf-text-link" onClick={removePhoto}>Remove Photo</button>}
              </div>
              <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose profile photograph" onChange={handlePhotoChange} hidden />
              <p className="sf-profile-photo-status" role="status">{decoding ? "Checking your photograph…" : selectedFile ? "New photo selected. Save Changes to upload it." : avatarRemoved && originalProfile.avatar ? "Your photo will be removed when you save." : ""}</p>
              {errors.avatar && <p className="sf-profile-error" role="alert">{errors.avatar}</p>}
            </div>
          </div>
          <div className="sf-profile-fields">
            <ProfileField label="Full name" name="name" type="text" autoComplete="name" required value={form.name} onChange={onChange} error={errors.name} />
            <ProfileField label="Email address" name="email" type="email" autoComplete="email" readOnly value={originalProfile.email} hint="Your sign-in email cannot be changed here." />
            <ProfileField label="Phone number" name="phone" type="tel" autoComplete="tel" value={form.phone} onChange={onChange} error={errors.phone} hint="Optional. Used to contact you about your delivery." />
            <ProfileField label="Delivery address" name="address" multiline rows={3} autoComplete="street-address" value={form.address} onChange={onChange} error={errors.address} hint="Your current delivery address. You can also confirm it at checkout." />
          </div>
        </fieldset>
        <div className="sf-profile-save">
          <button type="submit" className="sf-button" disabled={submitting || decoding}>{submitting ? "Saving changes…" : "Save Changes"}</button>
          <p>Changes are saved only when you select Save Changes.</p>
        </div>
        {feedback && <p className={`sf-profile-feedback sf-profile-feedback--${feedback.type}`} role={feedback.type === "error" ? "alert" : "status"}>
          {feedback.type === "success" && <FiCheck aria-hidden="true" />}{feedback.message}
        </p>}
      </form>}
    </AccountLayout>
  );
}

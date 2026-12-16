import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Save, LogOut, Camera, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useInterview } from '../../context/InterviewContext';
import { useToast } from '../../context/ToastContext';
import PageHeader from '../../components/common/PageHeader';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import AlertBanner from '../../components/common/AlertBanner';
import FormInput from '../../components/common/FormInput';
import FormSelect from '../../components/common/FormSelect';

const AVAILABLE_TECHS = ['Java', 'Python', 'JavaScript', 'React', 'Spring Boot', 'SQL'];
const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024;
const AVATAR_OUTPUT_SIZE = 320;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

async function processAvatarFile(file) {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP, or GIF).');
  }
  if (file.size > MAX_AVATAR_FILE_BYTES) {
    throw new Error('Profile photo must be smaller than 5 MB.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
  if (isJsdom || typeof Image === 'undefined' || typeof document === 'undefined') {
    return rawDataUrl;
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (url) => {
      if (settled) return;
      settled = true;
      resolve(url);
    };
    const timer = setTimeout(() => finish(rawDataUrl), 1500);
    const img = new Image();
    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = AVATAR_OUTPUT_SIZE;
        canvas.height = AVATAR_OUTPUT_SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(rawDataUrl);
          return;
        }
        const minSide = Math.min(img.width, img.height) || 1;
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);
        finish(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        finish(rawDataUrl);
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      finish(rawDataUrl);
    };
    img.src = rawDataUrl;
  });
}

export default function Profile() {
  const navigate = useNavigate();
  const { user, updateProfile, updateProfilePhoto, logout } = useAuth();
  const { history } = useInterview();
  const { toast } = useToast();
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    targetRole: user?.targetRole || '',
    experienceLevel: user?.experienceLevel || 'Fresher (0-1 yrs)',
    college: user?.college || '',
    degree: user?.degree || '',
    graduationYear: user?.graduationYear || '',
    bio: user?.bio || '',
    preferredTech: user?.preferredTech || AVAILABLE_TECHS,
  });

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || user.fullName || '',
        email: user.email || '',
        targetRole: user.targetRole || '',
        experienceLevel: user.experienceLevel || 'Fresher (0-1 yrs)',
        college: user.college || '',
        degree: user.degree || '',
        graduationYear: user.graduationYear || '',
        bio: user.bio || '',
        preferredTech: user.preferredTech || AVAILABLE_TECHS,
      });
    }
  }, [user]);

  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [saveError, setSaveError] = useState('');

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSaveError('');
    setIsProcessingPhoto(true);
    try {
      const processedUrl = await processAvatarFile(file);
      updateProfilePhoto(processedUrl);
      toast.success('Profile photo updated.');
    } catch (err) {
      setSaveError(err.message || 'Could not update profile photo.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setSaveError('');
    updateProfilePhoto('');
    toast.success('Profile photo removed.');
  };

  const toggleTech = (tech) => {
    setFormData((prev) => {
      const exists = prev.preferredTech.includes(tech);
      return {
        ...prev,
        preferredTech: exists
          ? prev.preferredTech.filter((t) => t !== tech)
          : [...prev.preferredTech, tech],
      };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim()) {
      setSaveError('Full name and email address are required.');
      return;
    }

    setIsSaving(true);
    setSaveError('');
    setIsSaved(false);
    try {
      await updateProfile(formData);
      setIsSaved(true);
      toast.success('Profile changes saved to your account.');
      setTimeout(() => setIsSaved(false), 3000);
    } catch (err) {
      setSaveError(err.message || 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const completedInterviews = history.filter((h) => h.status === 'COMPLETED');
  const completedCount = completedInterviews.length;
  const avgScore =
    completedCount > 0
      ? Math.round(
          completedInterviews.reduce((a, b) => a + (b.score ?? b.overallScore ?? 0), 0) /
            completedCount
        )
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Candidate Profile"
        description="Manage your account details, academic background, and target placement role."
        actions={
          <Button
            variant="secondary"
            size="sm"
            icon={LogOut}
            onClick={handleLogout}
            className="text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
          >
            Sign Out
          </Button>
        }
      />

      {isSaved && (
        <AlertBanner variant="success" message="Profile changes saved to your account." />
      )}
      {saveError && <AlertBanner variant="error" message={saveError} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-5">
          <Card>
            <div className="flex flex-col items-center text-center">
              <div className="relative group">
                <div className="w-24 h-24 rounded-full overflow-hidden bg-[#232F3E] dark:bg-[#FF9900] text-[#FFD814] dark:text-[#0F1111] font-bold text-3xl flex items-center justify-center shadow-md ring-4 ring-[#F0F2F2] dark:ring-slate-700">
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={formData.name || 'Candidate profile photo'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    user?.avatarInitials ||
                    (user?.name ? user.name.slice(0, 2).toUpperCase() : 'IP')
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessingPhoto}
                  aria-label="Upload profile photo"
                  title="Upload profile photo"
                  className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] border-2 border-white dark:border-[#18202B] flex items-center justify-center shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handlePhotoSelect}
                  aria-label="Choose profile photo file"
                  className="hidden"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessingPhoto}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D5D9D9] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B] px-3 py-1 text-xs font-semibold text-[#0F1111] dark:text-white hover:bg-[#EAEDED] dark:hover:bg-[#232F3E] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-3 h-3 text-[#007185] dark:text-[#FEBD69]" />
                  <span>
                    {isProcessingPhoto
                      ? 'Saving...'
                      : user?.avatarUrl
                      ? 'Change Photo'
                      : 'Add Profile Photo'}
                  </span>
                </button>

                {user?.avatarUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-xs font-semibold text-[#CC0C39] dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                )}
              </div>

              <p className="mt-1.5 text-[11px] text-[#565959] dark:text-slate-400">
                Saved locally in this browser profile
              </p>

              <h2 className="mt-3 text-xl font-bold text-[#0F1111] dark:text-white">
                {formData.name || 'Candidate'}
              </h2>
              {formData.targetRole && (
                <p className="text-xs font-semibold text-[#007185] dark:text-[#FEBD69] mt-0.5">
                  {formData.targetRole}
                </p>
              )}

              <div className="mt-2 flex items-center gap-1.5 text-xs text-[#565959] dark:text-slate-400">
                <Mail className="w-3.5 h-3.5 text-[#FF9900]" />
                <span>{formData.email}</span>
              </div>

              {user?.username && (
                <div className="mt-1 text-[11px] font-mono text-[#565959] dark:text-slate-400">
                  @{user.username}
                </div>
              )}

              {formData.bio && (
                <p className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 text-xs text-[#565959] dark:text-slate-300 leading-relaxed text-left w-full">
                  {formData.bio}
                </p>
              )}
            </div>
          </Card>

          <Card title="Academic Background" subtitle="Institution and graduation details">
            <dl className="space-y-3 text-xs">
              <div>
                <dt className="text-[#565959] dark:text-slate-400">College / University</dt>
                <dd className="font-semibold text-[#0F1111] dark:text-white mt-0.5">
                  {formData.college || 'Not specified'}
                </dd>
              </div>
              <div>
                <dt className="text-[#565959] dark:text-slate-400">Degree Program</dt>
                <dd className="font-semibold text-[#0F1111] dark:text-white mt-0.5">
                  {formData.degree || 'Not specified'}
                </dd>
              </div>
              <div>
                <dt className="text-[#565959] dark:text-slate-400">Graduation Year</dt>
                <dd className="font-semibold text-[#0F1111] dark:text-white mt-0.5 tabular-nums">
                  {formData.graduationYear || 'Not specified'}
                </dd>
              </div>
            </dl>
          </Card>

          <Card title="Preparation Summary">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B] border border-[#D5D9D9] dark:border-slate-700 text-center">
                <span className="text-[11px] text-[#565959] dark:text-slate-400 block">
                  Completed
                </span>
                <span className="text-2xl font-bold text-[#0F1111] dark:text-white tabular-nums">
                  {completedCount}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B] border border-[#D5D9D9] dark:border-slate-700 text-center">
                <span className="text-[11px] text-[#565959] dark:text-slate-400 block">
                  Avg Score
                </span>
                <span className="text-2xl font-bold text-[#067D62] dark:text-[#FFD814] tabular-nums">
                  {completedCount > 0 ? `${avgScore}%` : '—'}
                </span>
              </div>
            </div>
          </Card>
        </div>

        <Card
          className="lg:col-span-8"
          title="Edit Profile Information"
          subtitle="Updates are persisted to your account in the Spring Boot & MySQL backend"
        >
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput
                label="Full Name"
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />

              <FormInput
                label="Email Address"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput
                label="Target Role"
                type="text"
                value={formData.targetRole}
                onChange={(e) => setFormData({ ...formData, targetRole: e.target.value })}
                placeholder="e.g. Software Engineer"
              />

              <FormSelect
                label="Experience Level"
                value={formData.experienceLevel}
                onChange={(e) =>
                  setFormData({ ...formData, experienceLevel: e.target.value })
                }
                options={[
                  { value: 'Fresher (0-1 yrs)', label: 'Fresher (0-1 yrs)' },
                  { value: 'Entry Level (0-1 yrs)', label: 'Entry Level (0-1 yrs)' },
                  { value: 'Junior (1-2 yrs)', label: 'Junior (1-2 yrs)' },
                  { value: 'Mid-level (3-5 yrs)', label: 'Mid-level (3-5 yrs)' },
                  { value: 'Senior (5+ yrs)', label: 'Senior (5+ yrs)' },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormInput
                label="College / Institute"
                type="text"
                value={formData.college}
                onChange={(e) => setFormData({ ...formData, college: e.target.value })}
                placeholder="University name"
              />

              <FormInput
                label="Degree Program"
                type="text"
                value={formData.degree}
                onChange={(e) => setFormData({ ...formData, degree: e.target.value })}
                placeholder="e.g. B.Tech CSE"
              />

              <FormInput
                label="Graduation Year"
                type="text"
                value={formData.graduationYear}
                onChange={(e) =>
                  setFormData({ ...formData, graduationYear: e.target.value })
                }
                placeholder="e.g. 2026"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F1111] dark:text-slate-200 mb-1">
                Bio &amp; Preparation Goals
              </label>
              <textarea
                rows={3}
                value={formData.bio}
                onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                placeholder="Briefly summarize your technical focus and interview preparation goals..."
                className="w-full p-3 rounded-md border border-[#888C8C] dark:border-slate-700 bg-white dark:bg-[#0F141B] text-sm text-[#0F1111] dark:text-[#F3F4F6] placeholder-slate-400 focus:outline-none focus:border-[#007185] focus:ring-2 focus:ring-[#FF9900]/30 leading-relaxed transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F1111] dark:text-slate-200 mb-1.5">
                Preferred Practice Technologies (Saved in Browser)
              </label>
              <div className="flex flex-wrap gap-2">
                {AVAILABLE_TECHS.map((t) => {
                  const isChecked = formData.preferredTech.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleTech(t)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                        isChecked
                          ? 'bg-[#232F3E] text-[#FFD814] border-[#232F3E] dark:bg-[#FFD814] dark:text-[#0F1111] shadow-xs'
                          : 'bg-[#F7F8FA] dark:bg-[#0F141B] text-[#0F1111] dark:text-slate-300 border-[#D5D9D9] dark:border-slate-700 hover:bg-[#EAEDED]'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-[#565959] dark:text-slate-400">
                Profile fields sync with your authenticated account.
              </span>
              <Button type="submit" variant="primary" size="md" loading={isSaving} icon={Save}>
                {isSaving ? 'Saving...' : 'Save Profile'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}

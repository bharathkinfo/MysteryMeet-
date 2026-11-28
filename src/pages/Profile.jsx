import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useDebounce } from '../hooks/useDebounce';
import * as meService from '../services/meService';
import { getAvatarObj } from '../utils/avatar';

const LEVEL_BADGE_STYLE = {
  Strong: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  Intermediate: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Beginner: 'bg-slate-800 text-slate-300 border-slate-700',
};

function buildDraft(user) {
  return {
    dept: user?.dept || '',
    year: user?.year || '',
    role: user?.role || '',
    skills: Array.isArray(user?.skills)
      ? user.skills.map((s) => ({ tag: s.tag || s.name, level: s.level }))
      : [],
    strongestSkill: user?.strongestSkill || '',
    interests: Array.isArray(user?.interests) ? user.interests : [],
    lookingFor: Array.isArray(user?.lookingFor) ? user.lookingFor : [],
    projects: Array.isArray(user?.projects)
      ? user.projects.map((p) => ({
          title: p.title || '',
          description: p.description || '',
          techUsed: Array.isArray(p.techUsed) ? p.techUsed.join(', ') : p.techUsed || '',
        }))
      : [],
    appearanceHint: user?.appearanceHint || '',
    funFact: user?.funFact || '',
    links: {
      github: user?.links?.github || '',
      linkedin: user?.links?.linkedin || '',
      portfolio: user?.links?.portfolio || '',
    },
  };
}

export default function Profile() {
  const { user, isProfileComplete, updateProfile, logout } = useAuth();
  const navigate = useNavigate();

  const [editing, setEditing] = useState(!isProfileComplete);
  const [draft, setDraft] = useState(() => buildDraft(user));
  const [meta, setMeta] = useState({
    roles: ['Frontend', 'Backend', 'Full-stack', 'AI/ML', 'Data', 'Mobile', 'DevOps', 'UI/UX', 'Other'],
    skills: [],
    skillLevels: ['Beginner', 'Intermediate', 'Strong'],
    interests: [],
    lookingFor: [],
  });
  const [skillSearch, setSkillSearch] = useState('');
  const debouncedSearch = useDebounce(skillSearch, 200);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    meService
      .getMeta()
      .then((data) => setMeta(data))
      .catch(() => {});
  }, []);

  const currentAvatar = getAvatarObj(user?.userId);

  const toggleSkill = (skillTag) => {
    setDraft((prev) => {
      const exists = prev.skills.some((s) => s.tag === skillTag);
      if (exists) {
        const nextSkills = prev.skills.filter((s) => s.tag !== skillTag);
        return {
          ...prev,
          skills: nextSkills,
          strongestSkill: prev.strongestSkill === skillTag ? '' : prev.strongestSkill,
        };
      }
      if (prev.skills.length >= 10) return prev;
      return {
        ...prev,
        skills: [...prev.skills, { tag: skillTag, level: 'Intermediate' }],
      };
    });
  };

  const setSkillLevel = (skillTag, level) => {
    setDraft((prev) => ({
      ...prev,
      skills: prev.skills.map((s) => (s.tag === skillTag ? { ...s, level } : s)),
    }));
  };

  const toggleChip = (field, value) => {
    setDraft((prev) => {
      const list = prev[field];
      const next = list.includes(value) ? list.filter((i) => i !== value) : [...list, value];
      return { ...prev, [field]: next };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSavedMsg('');
    if (!draft.role) return setError('Please select your primary role.');
    if (draft.skills.length < 3 || draft.skills.length > 10) {
      return setError('Select between 3 and 10 skills.');
    }
    if (!draft.strongestSkill) return setError('Select your 1 strongest skill.');

    setSaving(true);
    try {
      await updateProfile({
        role: draft.role,
        skills: draft.skills,
        strongestSkill: draft.strongestSkill,
        interests: draft.interests,
        lookingFor: draft.lookingFor,
        dept: draft.dept.trim(),
        year: draft.year.trim(),
        appearanceHint:
          draft.appearanceHint.trim() || 'Wearing attendee badge near the main area',
        funFact: draft.funFact.trim(),
        projects: draft.projects
          .filter((p) => p.title.trim())
          .map((p) => ({
            title: p.title.trim(),
            description: p.description.trim(),
            techUsed: p.techUsed
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean),
          })),
        links: draft.links,
      });
      setEditing(false);
      setSavedMsg('Profile updated.');
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const filteredSkills = (meta.skills || []).filter((s) =>
    s.toLowerCase().includes(debouncedSearch.toLowerCase()),
  );

  if (!editing) {
    return (
      <div className="space-y-4">
        {savedMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs">
            {savedMsg}
          </div>
        )}

        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-14 h-14 rounded-full ${currentAvatar.bg} flex items-center justify-center text-2xl shrink-0`}>
                {currentAvatar.emoji}
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold truncate">{user?.name || 'Attendee'}</h1>
                <p className="text-xs text-indigo-300 font-medium">{user?.role || 'Role not set'}</p>
                <p className="text-xs text-slate-400 truncate">
                  {[user?.college, user?.dept, user?.year].filter(Boolean).join(' • ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setDraft(buildDraft(user));
                setEditing(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold shrink-0"
            >
              Edit
            </button>
          </div>

          {user?.strongestSkill && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-200 text-xs">
              <span>★ Strongest Skill:</span>
              <span className="font-semibold">{user.strongestSkill}</span>
            </div>
          )}

          {user?.appearanceHint && (
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300">
              <span className="text-slate-400 block mb-0.5">How to spot me:</span>
              {user.appearanceHint}
            </div>
          )}
        </section>

        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Skills ({user?.skills?.length || 0})
          </h2>
          <div className="flex flex-wrap gap-2">
            {(user?.skills || []).map((s) => (
              <span
                key={s.tag}
                className={`px-2.5 py-1 rounded-full text-xs border ${
                  LEVEL_BADGE_STYLE[s.level] || LEVEL_BADGE_STYLE.Beginner
                }`}
              >
                {s.tag} · {s.level}
              </span>
            ))}
          </div>
        </section>

        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Private Account Info
            </h2>
            <span className="text-[11px] text-slate-500">Hidden from players</span>
          </div>
          <div className="text-xs space-y-1 text-slate-300">
            <p>Email: {user?.email || '—'}</p>
            {user?.mobile && <p>Mobile: {user.mobile}</p>}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 text-xs font-semibold transition"
          >
            Sign Out
          </button>
        </section>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">Edit Profile</h1>
        {isProfileComplete && (
          <button type="button" onClick={() => setEditing(false)} className="text-xs text-slate-400">
            Cancel
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
          {error}
        </div>
      )}

      <select
        required
        value={draft.role}
        onChange={(e) => setDraft({ ...draft, role: e.target.value })}
        className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
      >
        <option value="">Select primary role</option>
        {meta.roles.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>

      <div className="space-y-2">
        <div className="flex justify-between text-xs text-slate-300">
          <span>Skills (3 to 10) *</span>
          <span className="font-mono text-indigo-300">{draft.skills.length}/10</span>
        </div>
        <input
          type="text"
          value={skillSearch}
          onChange={(e) => setSkillSearch(e.target.value)}
          placeholder="Search skills..."
          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs"
        />
        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-lg bg-slate-950 border border-slate-800">
          {filteredSkills.map((skill) => {
            const selected = draft.skills.some((s) => s.tag === skill);
            return (
              <button
                type="button"
                key={skill}
                onClick={() => toggleSkill(skill)}
                className={`px-2.5 py-1 rounded-full text-xs border ${
                  selected ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                {skill}
              </button>
            );
          })}
        </div>

        {draft.skills.map((item) => (
          <div
            key={item.tag}
            className="flex items-center justify-between gap-2 bg-slate-950 px-3 py-2 rounded-lg border border-slate-800"
          >
            <span className="text-xs font-medium truncate">{item.tag}</span>
            <div className="flex gap-1">
              {meta.skillLevels.map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  onClick={() => setSkillLevel(item.tag, lvl)}
                  className={`px-2 py-0.5 rounded text-[11px] ${
                    item.level === lvl ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {lvl.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <select
        required
        value={draft.strongestSkill}
        onChange={(e) => setDraft({ ...draft, strongestSkill: e.target.value })}
        disabled={draft.skills.length === 0}
        className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
      >
        <option value="">Choose #1 strongest skill</option>
        {draft.skills.map((s) => (
          <option key={s.tag} value={s.tag}>
            {s.tag} ({s.level})
          </option>
        ))}
      </select>

      <div className="flex flex-wrap gap-1.5">
        {meta.interests.map((tag) => (
          <button
            type="button"
            key={tag}
            onClick={() => toggleChip('interests', tag)}
            className={`px-2.5 py-1 rounded-full text-xs border ${
              draft.interests.includes(tag)
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-slate-950 border-slate-700 text-slate-300'
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {meta.lookingFor.map((tag) => (
          <button
            type="button"
            key={tag}
            onClick={() => toggleChip('lookingFor', tag)}
            className={`px-2.5 py-1 rounded-full text-xs border ${
              draft.lookingFor.includes(tag)
                ? 'bg-purple-600 border-purple-400 text-white'
                : 'bg-slate-950 border-slate-700 text-slate-300'
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      <input
        type="text"
        maxLength={100}
        value={draft.appearanceHint}
        onChange={(e) => setDraft({ ...draft, appearanceHint: e.target.value })}
        placeholder="How can people spot you today? (max 100 chars)"
        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm"
      />
      <input
        type="text"
        maxLength={120}
        value={draft.funFact}
        onChange={(e) => setDraft({ ...draft, funFact: e.target.value })}
        placeholder="Fun fact (max 120 chars)"
        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm"
      />

      <button
        type="submit"
        disabled={saving}
        className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-semibold text-sm"
      >
        {saving ? 'Saving...' : 'Save Changes'}
      </button>
    </form>
  );
}

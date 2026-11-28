import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useDebounce } from '../hooks/useDebounce';
import * as meService from '../services/meService';

export default function SignupWizard() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isAuthenticated, eventCode, signup, updateProfile, joinEvent } = useAuth();

  const initialStep = searchParams.get('step') === '2' || isAuthenticated ? 2 : 1;
  const [step, setStep] = useState(initialStep);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [account, setAccount] = useState({
    name: '',
    email: '',
    mobile: '',
    password: '',
    college: '',
    dept: '',
    year: '',
  });

  const [meta, setMeta] = useState({
    roles: ['Frontend', 'Backend', 'Full-stack', 'AI/ML', 'Data', 'Mobile', 'DevOps', 'UI/UX', 'Other'],
    skills: [],
    skillLevels: ['Beginner', 'Intermediate', 'Strong'],
    interests: [],
    lookingFor: [],
  });

  const [skillSearch, setSkillSearch] = useState('');
  const debouncedSearch = useDebounce(skillSearch, 200);

  const [profile, setProfile] = useState({
    role: user?.role || '',
    skills: (user?.skills || []).map((s) => ({ tag: s.tag || s.name, level: s.level })),
    strongestSkill: user?.strongestSkill || '',
    interests: user?.interests || [],
    lookingFor: user?.lookingFor || [],
    projects: (user?.projects || []).map((p) => ({
      title: p.title || '',
      description: p.description || '',
      techUsed: Array.isArray(p.techUsed) ? p.techUsed.join(', ') : p.techUsed || '',
    })),
    appearanceHint: user?.appearanceHint || '',
    funFact: user?.funFact || '',
    links: {
      github: user?.links?.github || '',
      linkedin: user?.links?.linkedin || '',
      portfolio: user?.links?.portfolio || '',
    },
  });

  useEffect(() => {
    meService
      .getMeta()
      .then((data) => setMeta(data))
      .catch(() => {});
  }, []);

  const handleStep1Submit = async (e) => {
    e.preventDefault();
    setError('');
    const trimmedName = account.name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      return setError('Full name must be between 2 and 60 characters.');
    }
    if (!/^\d{10}$/.test(account.mobile.trim())) {
      return setError('Mobile number must be exactly 10 digits.');
    }
    if (account.password.length < 8) {
      return setError('Password must be at least 8 characters.');
    }
    if (!account.college.trim()) {
      return setError('College or Company is required.');
    }

    setSubmitting(true);
    try {
      await signup({
        ...account,
        name: trimmedName,
        email: account.email.trim().toLowerCase(),
        mobile: account.mobile.trim(),
        college: account.college.trim(),
      });
      if (eventCode) await joinEvent(eventCode);
      setStep(2);
    } catch (err) {
      setError(err.friendlyMessage || 'Signup failed. Email or mobile may already be registered.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSkill = (skillTag) => {
    setProfile((prev) => {
      const exists = prev.skills.find((s) => s.tag === skillTag);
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
    setProfile((prev) => ({
      ...prev,
      skills: prev.skills.map((s) => (s.tag === skillTag ? { ...s, level } : s)),
    }));
  };

  const toggleChip = (field, value) => {
    setProfile((prev) => {
      const list = prev[field];
      const next = list.includes(value) ? list.filter((i) => i !== value) : [...list, value];
      return { ...prev, [field]: next };
    });
  };

  const addProject = () => {
    if (profile.projects.length >= 3) return;
    setProfile((prev) => ({
      ...prev,
      projects: [...prev.projects, { title: '', description: '', techUsed: '' }],
    }));
  };

  const updateProject = (idx, key, val) => {
    setProfile((prev) => ({
      ...prev,
      projects: prev.projects.map((p, i) => (i === idx ? { ...p, [key]: val } : p)),
    }));
  };

  const removeProject = (idx) => {
    setProfile((prev) => ({
      ...prev,
      projects: prev.projects.filter((_, i) => i !== idx),
    }));
  };

  const handleStep2Submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!profile.role) return setError('Please choose your primary role.');
    if (profile.skills.length < 3 || profile.skills.length > 10) {
      return setError('Select between 3 and 10 skills.');
    }
    if (!profile.strongestSkill) return setError('Select your 1 strongest skill.');

    setSubmitting(true);
    try {
      const cleanProjects = profile.projects
        .filter((p) => p.title.trim())
        .map((p) => ({
          title: p.title.trim(),
          description: p.description.trim(),
          techUsed: p.techUsed
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        }));

      await updateProfile({
        role: profile.role,
        skills: profile.skills,
        strongestSkill: profile.strongestSkill,
        interests: profile.interests,
        lookingFor: profile.lookingFor,
        projects: cleanProjects,
        funFact: profile.funFact.trim(),
        appearanceHint:
          profile.appearanceHint.trim() || 'Wearing attendee badge near the main area',
        links: profile.links,
      });
      if (eventCode) await joinEvent(eventCode);
      navigate('/discover', { replace: true });
    } catch (err) {
      setError(err.friendlyMessage || 'Could not save profile.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredSkills = (meta.skills || []).filter((s) =>
    s.toLowerCase().includes(debouncedSearch.toLowerCase()),
  );

  return (
    <div className="min-h-screen bg-slate-950 text-white px-4 py-6">
      <div className="max-w-md mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Step {step} of 2</span>
            {eventCode && <span className="font-mono text-indigo-300">Event: {eventCode}</span>}
          </div>
          <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div className={`h-full bg-indigo-500 transition-all ${step === 1 ? 'w-1/2' : 'w-full'}`} />
          </div>
          <h1 className="text-xl font-bold pt-1">
            {step === 1 ? 'Create Your Account' : 'Build Your Skills Profile'}
          </h1>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
            {error}
          </div>
        )}

        {step === 1 && (
          <form onSubmit={handleStep1Submit} className="space-y-3.5">
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={account.name}
              onChange={(e) => setAccount({ ...account, name: e.target.value })}
              placeholder="Full Name *"
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
            />
            <input
              type="email"
              required
              value={account.email}
              onChange={(e) => setAccount({ ...account, email: e.target.value })}
              placeholder="Email *"
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
            />
            <input
              type="tel"
              inputMode="numeric"
              required
              maxLength={10}
              value={account.mobile}
              onChange={(e) => setAccount({ ...account, mobile: e.target.value.replace(/\D/g, '') })}
              placeholder="Mobile Number (10 digits) *"
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              value={account.password}
              onChange={(e) => setAccount({ ...account, password: e.target.value })}
              placeholder="Password (min 8 characters) *"
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
            />
            <input
              type="text"
              required
              value={account.college}
              onChange={(e) => setAccount({ ...account, college: e.target.value })}
              placeholder="College / Company *"
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={account.dept}
                onChange={(e) => setAccount({ ...account, dept: e.target.value })}
                placeholder="Dept (optional)"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
              <input
                type="text"
                value={account.year}
                onChange={(e) => setAccount({ ...account, year: e.target.value })}
                placeholder="Year (optional)"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-semibold text-sm transition"
            >
              {submitting ? 'Creating Account...' : 'Continue to Skills Profile'}
            </button>

            <p className="text-center text-xs text-slate-400">
              Already have an account?{' '}
              <Link to="/login" className="text-indigo-400 hover:underline">
                Log in
              </Link>
            </p>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleStep2Submit} className="space-y-4">
            <select
              required
              value={profile.role}
              onChange={(e) => setProfile({ ...profile, role: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
            >
              <option value="">Select primary role *</option>
              {meta.roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs text-slate-300">
                <span>Skills (3 to 10) *</span>
                <span className="font-mono text-indigo-300">{profile.skills.length}/10</span>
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
                  const selected = profile.skills.some((s) => s.tag === skill);
                  return (
                    <button
                      type="button"
                      key={skill}
                      onClick={() => toggleSkill(skill)}
                      className={`px-2.5 py-1 rounded-full text-xs border transition ${
                        selected
                          ? 'bg-indigo-600 border-indigo-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      {skill}
                    </button>
                  );
                })}
              </div>

              {profile.skills.map((item) => (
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
              value={profile.strongestSkill}
              onChange={(e) => setProfile({ ...profile, strongestSkill: e.target.value })}
              disabled={profile.skills.length === 0}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm disabled:opacity-50"
            >
              <option value="">Choose your #1 strongest skill *</option>
              {profile.skills.map((s) => (
                <option key={s.tag} value={s.tag}>
                  {s.tag} ({s.level})
                </option>
              ))}
            </select>

            <div>
              <p className="text-xs text-slate-300 mb-1.5">Interests</p>
              <div className="flex flex-wrap gap-1.5">
                {meta.interests.map((tag) => (
                  <button
                    type="button"
                    key={tag}
                    onClick={() => toggleChip('interests', tag)}
                    className={`px-2.5 py-1 rounded-full text-xs border ${
                      profile.interests.includes(tag)
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-slate-950 border-slate-700 text-slate-300'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs text-slate-300 mb-1.5">Looking For</p>
              <div className="flex flex-wrap gap-1.5">
                {meta.lookingFor.map((tag) => (
                  <button
                    type="button"
                    key={tag}
                    onClick={() => toggleChip('lookingFor', tag)}
                    className={`px-2.5 py-1 rounded-full text-xs border ${
                      profile.lookingFor.includes(tag)
                        ? 'bg-purple-600 border-purple-400 text-white'
                        : 'bg-slate-950 border-slate-700 text-slate-300'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Projects (optional, max 3)</span>
                {profile.projects.length < 3 && (
                  <button type="button" onClick={addProject} className="text-indigo-400 hover:underline">
                    + Add Project
                  </button>
                )}
              </div>
              {profile.projects.map((proj, idx) => (
                <div key={idx} className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Project #{idx + 1}</span>
                    <button type="button" onClick={() => removeProject(idx)} className="text-red-400">
                      Remove
                    </button>
                  </div>
                  <input
                    type="text"
                    value={proj.title}
                    onChange={(e) => updateProject(idx, 'title', e.target.value)}
                    placeholder="Title"
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
                  />
                  <input
                    type="text"
                    value={proj.description}
                    onChange={(e) => updateProject(idx, 'description', e.target.value)}
                    placeholder="Description"
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
                  />
                  <input
                    type="text"
                    value={proj.techUsed}
                    onChange={(e) => updateProject(idx, 'techUsed', e.target.value)}
                    placeholder="Tech used (comma-separated)"
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
                  />
                </div>
              ))}
            </div>

            <input
              type="text"
              maxLength={100}
              value={profile.appearanceHint}
              onChange={(e) => setProfile({ ...profile, appearanceHint: e.target.value })}
              placeholder="How can people spot you today? (max 100 chars)"
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
            />
            <input
              type="text"
              maxLength={120}
              value={profile.funFact}
              onChange={(e) => setProfile({ ...profile, funFact: e.target.value })}
              placeholder="Fun fact (max 120 chars)"
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-semibold text-sm transition"
            >
              {submitting ? 'Saving Profile...' : 'Save & Enter MeetupVerse'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

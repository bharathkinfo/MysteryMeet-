import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { USE_MOCKS } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { PRESET_AVATARS, getAvatarObj } from "../data/mockData";

const ROLES = [
  "Frontend",
  "Backend",
  "Full-stack",
  "AI/ML",
  "Data",
  "Mobile",
  "DevOps",
  "UI/UX",
  "Other",
];

const SKILL_LEVELS = ["Beginner", "Intermediate", "Strong"];

const FALLBACK_SKILLS = [
  "React", "Next.js", "Vue", "Angular", "TypeScript", "JavaScript", "HTML/CSS", "Tailwind CSS",
  "Node.js", "Express", "Python", "Django", "FastAPI", "Java", "Spring Boot", "Go", "Rust", "C++",
  "MongoDB", "PostgreSQL", "MySQL", "Redis", "GraphQL", "REST APIs", "Socket.IO",
  "PyTorch", "TensorFlow", "LangChain", "OpenAI/Gemini API", "NLP", "Computer Vision", "Data Science",
  "Flutter", "React Native", "Swift", "Kotlin",
  "Docker", "Kubernetes", "AWS", "GCP", "Azure", "Linux", "CI/CD", "Git",
  "Figma", "UI Design", "UX Research", "Product Management", "Cybersecurity", "Blockchain",
];

const INTEREST_OPTIONS = [
  "GenAI",
  "Web3",
  "Startups",
  "Open source",
  "Cloud",
  "Robotics",
  "Design Systems",
  "FinTech",
  "Gaming",
];

const LOOKING_FOR_OPTIONS = [
  "Co-founder",
  "Teammates",
  "Mentor",
  "Job",
  "Just networking",
];

const LEVEL_BADGE_STYLE = {
  Strong: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
  Intermediate: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  Beginner: "bg-slate-800 text-slate-300 border-slate-700",
};

function buildDraft(user) {
  return {
    name: user?.name || "",
    collegeOrCompany: user?.collegeOrCompany || "",
    departmentYear: user?.departmentYear || "",
    avatar: user?.avatar || "av1",
    role: user?.role || "",
    skills: Array.isArray(user?.skills) ? user.skills : [],
    strongestSkill: user?.strongestSkill || "",
    interests: Array.isArray(user?.interests) ? user.interests : [],
    lookingFor: Array.isArray(user?.lookingFor) ? user.lookingFor : [],
    projects: Array.isArray(user?.projects) ? user.projects : [],
    appearanceHint: user?.appearanceHint || "",
    funFact: user?.funFact || "",
    links: {
      github: user?.links?.github || "",
      linkedin: user?.links?.linkedin || "",
      portfolio: user?.links?.portfolio || "",
    },
  };
}

export default function Profile() {
  const { user, isProfileComplete, updateProfile, logout } = useAuth();
  const navigate = useNavigate();

  const [editing, setEditing] = useState(!isProfileComplete);
  const [draft, setDraft] = useState(() => buildDraft(user));
  const [availableSkills, setAvailableSkills] = useState(FALLBACK_SKILLS);
  const [skillSearch, setSkillSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    if (USE_MOCKS) return;
    api
      .get("/meta/skills")
      .then((res) => {
        if (Array.isArray(res.data?.skills) && res.data.skills.length) {
          setAvailableSkills(res.data.skills);
        }
      })
      .catch(() => {});
  }, []);

  const currentAvatar = getAvatarObj(user?.avatar);

  const startEditing = () => {
    setDraft(buildDraft(user));
    setError("");
    setSavedMsg("");
    setEditing(true);
  };

  const cancelEditing = () => {
    setDraft(buildDraft(user));
    setError("");
    setEditing(false);
  };

  const toggleSkill = (skillName) => {
    setDraft((prev) => {
      const exists = prev.skills.some((s) => s.name === skillName);
      if (exists) {
        const nextSkills = prev.skills.filter((s) => s.name !== skillName);
        return {
          ...prev,
          skills: nextSkills,
          strongestSkill:
            prev.strongestSkill === skillName ? "" : prev.strongestSkill,
        };
      }
      if (prev.skills.length >= 10) return prev;
      return {
        ...prev,
        skills: [...prev.skills, { name: skillName, level: "Intermediate" }],
      };
    });
  };

  const setSkillLevel = (skillName, level) => {
    setDraft((prev) => ({
      ...prev,
      skills: prev.skills.map((s) =>
        s.name === skillName ? { ...s, level } : s
      ),
    }));
  };

  const toggleChip = (field, value) => {
    setDraft((prev) => {
      const list = prev[field];
      const next = list.includes(value)
        ? list.filter((i) => i !== value)
        : [...list, value];
      return { ...prev, [field]: next };
    });
  };

  const addProject = () => {
    if (draft.projects.length >= 3) return;
    setDraft((prev) => ({
      ...prev,
      projects: [...prev.projects, { title: "", description: "", techUsed: "" }],
    }));
  };

  const updateProject = (idx, key, val) => {
    setDraft((prev) => ({
      ...prev,
      projects: prev.projects.map((p, i) =>
        i === idx ? { ...p, [key]: val } : p
      ),
    }));
  };

  const removeProject = (idx) => {
    setDraft((prev) => ({
      ...prev,
      projects: prev.projects.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSavedMsg("");

    const trimmedName = draft.name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      return setError("Full name must be between 2 and 60 characters.");
    }
    if (!draft.role) {
      return setError("Please select your primary role.");
    }
    if (draft.skills.length < 3 || draft.skills.length > 10) {
      return setError("Select between 3 and 10 skills.");
    }
    if (!draft.strongestSkill) {
      return setError("Select your 1 strongest skill.");
    }

    setSaving(true);
    try {
      await updateProfile({
        ...draft,
        name: trimmedName,
        collegeOrCompany: draft.collegeOrCompany.trim(),
        departmentYear: draft.departmentYear.trim(),
        appearanceHint: draft.appearanceHint.trim(),
        funFact: draft.funFact.trim(),
        projects: draft.projects.filter((p) => p.title.trim()),
      });
      setEditing(false);
      setSavedMsg("Profile updated.");
    } catch (err) {
      setError(err.friendlyMessage || "Failed to update profile. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const filteredSkills = availableSkills.filter((s) =>
    s.toLowerCase().includes(skillSearch.toLowerCase())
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
              <div
                className={`w-14 h-14 rounded-full ${currentAvatar.bg} flex items-center justify-center text-2xl shrink-0`}
              >
                {currentAvatar.emoji}
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold truncate">
                  {user?.name || "Attendee"}
                </h1>
                <p className="text-xs text-indigo-300 font-medium">
                  {user?.role || "Role not set"}
                </p>
                <p className="text-xs text-slate-400 truncate">
                  {[user?.collegeOrCompany, user?.departmentYear]
                    .filter(Boolean)
                    .join(" • ") || "Add your college or company"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={startEditing}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold shrink-0 transition"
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
          {user?.skills?.length ? (
            <div className="flex flex-wrap gap-2">
              {user.skills.map((s) => (
                <span
                  key={s.name}
                  className={`px-2.5 py-1 rounded-full text-xs border ${
                    LEVEL_BADGE_STYLE[s.level] || LEVEL_BADGE_STYLE.Beginner
                  }`}
                >
                  {s.name} · {s.level}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No skills added yet.</p>
          )}
        </section>

        {(user?.interests?.length > 0 || user?.lookingFor?.length > 0) && (
          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            {user?.interests?.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Interests
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {user.interests.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {user?.lookingFor?.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Looking For
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {user.lookingFor.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-full bg-purple-500/15 text-purple-300 text-xs"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {user?.projects?.length > 0 && (
          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Projects
            </h2>
            <div className="space-y-2.5">
              {user.projects.map((proj, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1"
                >
                  <p className="text-sm font-semibold">{proj.title}</p>
                  {proj.description && (
                    <p className="text-xs text-slate-400">{proj.description}</p>
                  )}
                  {proj.techUsed && (
                    <p className="text-[11px] font-mono text-indigo-300">
                      {proj.techUsed}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {(user?.funFact ||
          user?.links?.github ||
          user?.links?.linkedin ||
          user?.links?.portfolio) && (
          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            {user?.funFact && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Fun Fact
                </h2>
                <p className="text-sm text-slate-200">{user.funFact}</p>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              {user?.links?.github && (
                <a
                  href={user.links.github}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                >
                  GitHub ↗
                </a>
              )}
              {user?.links?.linkedin && (
                <a
                  href={user.links.linkedin}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                >
                  LinkedIn ↗
                </a>
              )}
              {user?.links?.portfolio && (
                <a
                  href={user.links.portfolio}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                >
                  Portfolio ↗
                </a>
              )}
            </div>
          </section>
        )}

        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Private Account Info
            </h2>
            <span className="text-[11px] text-slate-500">Hidden from players</span>
          </div>
          <div className="text-xs space-y-1 text-slate-300">
            <p>Email: {user?.email || "—"}</p>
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
    <form
      onSubmit={handleSave}
      className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5"
    >
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">Edit Profile</h1>
        {isProfileComplete && (
          <button
            type="button"
            onClick={cancelEditing}
            className="text-xs text-slate-400 hover:text-white"
          >
            Cancel
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
          {error}
        </div>
      )}

      <div>
        <label className="block text-xs text-slate-300 mb-2">Avatar</label>
        <div className="flex gap-2.5 flex-wrap">
          {PRESET_AVATARS.map((av) => (
            <button
              type="button"
              key={av.id}
              onClick={() => setDraft({ ...draft, avatar: av.id })}
              className={`w-11 h-11 rounded-full flex items-center justify-center text-xl ${
                av.bg
              } ${
                draft.avatar === av.id
                  ? "ring-2 ring-white ring-offset-2 ring-offset-slate-900"
                  : "opacity-70"
              }`}
            >
              {av.emoji}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <label className="block text-xs text-slate-300 mb-1">Full Name *</label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={60}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-300 mb-1">
            College / Company
          </label>
          <input
            type="text"
            value={draft.collegeOrCompany}
            onChange={(e) =>
              setDraft({ ...draft, collegeOrCompany: e.target.value })
            }
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-300 mb-1">
            Department & Year
          </label>
          <input
            type="text"
            value={draft.departmentYear}
            onChange={(e) =>
              setDraft({ ...draft, departmentYear: e.target.value })
            }
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-300 mb-1">
            Primary Role *
          </label>
          <select
            required
            value={draft.role}
            onChange={(e) => setDraft({ ...draft, role: e.target.value })}
            className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
          >
            <option value="">Select primary role</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <label className="text-xs text-slate-300">
            Skills (pick 3 to 10) *
          </label>
          <span className="text-xs font-mono text-indigo-300">
            {draft.skills.length}/10
          </span>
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
            const selected = draft.skills.some((s) => s.name === skill);
            return (
              <button
                type="button"
                key={skill}
                onClick={() => toggleSkill(skill)}
                className={`px-2.5 py-1 rounded-full text-xs border transition ${
                  selected
                    ? "bg-indigo-600 border-indigo-400 text-white"
                    : "bg-slate-900 border-slate-700 text-slate-300"
                }`}
              >
                {skill}
              </button>
            );
          })}
        </div>

        {draft.skills.length > 0 && (
          <div className="space-y-2 pt-1">
            {draft.skills.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between gap-2 bg-slate-950 px-3 py-2 rounded-lg border border-slate-800"
              >
                <span className="text-xs font-medium truncate">{item.name}</span>
                <div className="flex gap-1">
                  {SKILL_LEVELS.map((lvl) => (
                    <button
                      type="button"
                      key={lvl}
                      onClick={() => setSkillLevel(item.name, lvl)}
                      className={`px-2 py-0.5 rounded text-[11px] ${
                        item.level === lvl
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {lvl.slice(0, 3)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <label className="block text-xs text-slate-300 mb-1">
          Strongest Skill *
        </label>
        <select
          required
          value={draft.strongestSkill}
          onChange={(e) =>
            setDraft({ ...draft, strongestSkill: e.target.value })
          }
          disabled={draft.skills.length === 0}
          className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm disabled:opacity-50"
        >
          <option value="">Choose your #1 skill</option>
          {draft.skills.map((s) => (
            <option key={s.name} value={s.name}>
              {s.name} ({s.level})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs text-slate-300 mb-1.5">Interests</label>
        <div className="flex flex-wrap gap-1.5">
          {INTEREST_OPTIONS.map((tag) => {
            const active = draft.interests.includes(tag);
            return (
              <button
                type="button"
                key={tag}
                onClick={() => toggleChip("interests", tag)}
                className={`px-2.5 py-1 rounded-full text-xs border ${
                  active
                    ? "bg-emerald-600 border-emerald-400 text-white"
                    : "bg-slate-950 border-slate-700 text-slate-300"
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="block text-xs text-slate-300 mb-1.5">
          Looking For
        </label>
        <div className="flex flex-wrap gap-1.5">
          {LOOKING_FOR_OPTIONS.map((tag) => {
            const active = draft.lookingFor.includes(tag);
            return (
              <button
                type="button"
                key={tag}
                onClick={() => toggleChip("lookingFor", tag)}
                className={`px-2.5 py-1 rounded-full text-xs border ${
                  active
                    ? "bg-purple-600 border-purple-400 text-white"
                    : "bg-slate-950 border-slate-700 text-slate-300"
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs text-slate-300">Projects (max 3)</label>
          {draft.projects.length < 3 && (
            <button
              type="button"
              onClick={addProject}
              className="text-xs text-indigo-400 hover:underline"
            >
              + Add Project
            </button>
          )}
        </div>

        {draft.projects.map((proj, idx) => (
          <div
            key={idx}
            className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2"
          >
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400">Project #{idx + 1}</span>
              <button
                type="button"
                onClick={() => removeProject(idx)}
                className="text-xs text-red-400"
              >
                Remove
              </button>
            </div>
            <input
              type="text"
              value={proj.title}
              onChange={(e) => updateProject(idx, "title", e.target.value)}
              placeholder="Project title"
              className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
            />
            <input
              type="text"
              value={proj.description}
              onChange={(e) =>
                updateProject(idx, "description", e.target.value)
              }
              placeholder="One-line description"
              className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
            />
            <input
              type="text"
              value={proj.techUsed}
              onChange={(e) => updateProject(idx, "techUsed", e.target.value)}
              placeholder="Tech used"
              className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
            />
          </div>
        ))}
      </div>

      <div>
        <label className="block text-xs text-slate-300 mb-1">
          Appearance Hint (max 100 chars)
        </label>
        <input
          type="text"
          maxLength={100}
          value={draft.appearanceHint}
          onChange={(e) =>
            setDraft({ ...draft, appearanceHint: e.target.value })
          }
          placeholder="Blue hoodie near the coffee counter"
          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm"
        />
      </div>

      <div>
        <label className="block text-xs text-slate-300 mb-1">Fun Fact</label>
        <input
          type="text"
          value={draft.funFact}
          onChange={(e) => setDraft({ ...draft, funFact: e.target.value })}
          placeholder="I built my first website at 14"
          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm"
        />
      </div>

      <div className="space-y-2">
        <label className="block text-xs text-slate-300">Social Links</label>
        <input
          type="url"
          value={draft.links.github}
          onChange={(e) =>
            setDraft({
              ...draft,
              links: { ...draft.links, github: e.target.value },
            })
          }
          placeholder="https://github.com/username"
          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs"
        />
        <input
          type="url"
          value={draft.links.linkedin}
          onChange={(e) =>
            setDraft({
              ...draft,
              links: { ...draft.links, linkedin: e.target.value },
            })
          }
          placeholder="https://linkedin.com/in/username"
          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs"
        />
        <input
          type="url"
          value={draft.links.portfolio}
          onChange={(e) =>
            setDraft({
              ...draft,
              links: { ...draft.links, portfolio: e.target.value },
            })
          }
          placeholder="https://yourportfolio.dev"
          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs"
        />
      </div>

      <div className="flex gap-2.5 pt-1">
        {isProfileComplete && (
          <button
            type="button"
            onClick={cancelEditing}
            className="flex-1 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm transition"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="flex-1 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-semibold text-sm transition"
        >
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </form>
  );
}

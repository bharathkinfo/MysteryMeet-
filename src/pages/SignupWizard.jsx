import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api, { USE_MOCKS } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { PRESET_AVATARS } from "../data/mockData";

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

export default function SignupWizard() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isAuthenticated, eventCode, signup, updateProfile, joinEvent } =
    useAuth();

  const initialStep =
    searchParams.get("step") === "2" || isAuthenticated ? 2 : 1;
  const [step, setStep] = useState(initialStep);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [account, setAccount] = useState({
    name: "",
    email: "",
    mobile: "",
    password: "",
    collegeOrCompany: "",
    departmentYear: "",
  });

  const [availableSkills, setAvailableSkills] = useState(FALLBACK_SKILLS);
  const [skillSearch, setSkillSearch] = useState("");
  const [profile, setProfile] = useState({
    role: user?.role || "",
    skills: user?.skills || [],
    strongestSkill: user?.strongestSkill || "",
    interests: user?.interests || [],
    lookingFor: user?.lookingFor || [],
    projects: user?.projects || [],
    appearanceHint: user?.appearanceHint || "",
    funFact: user?.funFact || "",
    links: {
      github: user?.links?.github || "",
      linkedin: user?.links?.linkedin || "",
      portfolio: user?.links?.portfolio || "",
    },
    avatar: user?.avatar || "av1",
  });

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

  const handleStep1Submit = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedName = account.name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      return setError("Full name must be between 2 and 60 characters.");
    }
    if (!/^\\d{10}$/.test(account.mobile.trim())) {
      return setError("Mobile number must be exactly 10 digits.");
    }
    if (account.password.length < 8) {
      return setError("Password must be at least 8 characters.");
    }
    if (!account.collegeOrCompany.trim()) {
      return setError("College or Company is required.");
    }

    setSubmitting(true);
    try {
      await signup({
        ...account,
        name: trimmedName,
        email: account.email.trim().toLowerCase(),
        mobile: account.mobile.trim(),
      });
      if (eventCode) await joinEvent(eventCode);
      setStep(2);
    } catch (err) {
      setError(
        err.friendlyMessage ||
          "Signup failed. Email or mobile number may already be registered."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSkill = (skillName) => {
    setProfile((prev) => {
      const exists = prev.skills.find((s) => s.name === skillName);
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
    setProfile((prev) => ({
      ...prev,
      skills: prev.skills.map((s) =>
        s.name === skillName ? { ...s, level } : s
      ),
    }));
  };

  const toggleChip = (field, value) => {
    setProfile((prev) => {
      const list = prev[field];
      const next = list.includes(value)
        ? list.filter((item) => item !== value)
        : [...list, value];
      return { ...prev, [field]: next };
    });
  };

  const addProject = () => {
    if (profile.projects.length >= 3) return;
    setProfile((prev) => ({
      ...prev,
      projects: [...prev.projects, { title: "", description: "", techUsed: "" }],
    }));
  };

  const updateProject = (idx, key, val) => {
    setProfile((prev) => ({
      ...prev,
      projects: prev.projects.map((p, i) =>
        i === idx ? { ...p, [key]: val } : p
      ),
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
    setError("");

    if (!profile.role) {
      return setError("Please choose your primary role.");
    }
    if (profile.skills.length < 3 || profile.skills.length > 10) {
      return setError("Select between 3 and 10 skills.");
    }
    if (!profile.strongestSkill) {
      return setError("Select your 1 strongest skill.");
    }

    setSubmitting(true);
    try {
      const cleanProjects = profile.projects.filter((p) => p.title.trim());
      await updateProfile({
        ...profile,
        projects: cleanProjects,
        appearanceHint:
          profile.appearanceHint.trim() ||
          "Wearing attendee badge near the main area",
      });
      if (eventCode) await joinEvent(eventCode);
      navigate("/discover", { replace: true });
    } catch (err) {
      setError(err.friendlyMessage || "Could not save profile. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredSkills = availableSkills.filter((s) =>
    s.toLowerCase().includes(skillSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-950 text-white px-4 py-6">
      <div className="max-w-md mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Step {step} of 2</span>
            {eventCode && (
              <span className="font-mono text-indigo-300">
                Event: {eventCode}
              </span>
            )}
          </div>
          <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full bg-indigo-500 transition-all ${
                step === 1 ? "w-1/2" : "w-full"
              }`}
            />
          </div>
          <h1 className="text-xl font-bold pt-1">
            {step === 1 ? "Create Your Account" : "Build Your Skills Profile"}
          </h1>
          <p className="text-xs text-slate-400">
            {step === 1
              ? "Takes under 30 seconds. Your email and mobile stay private."
              : "Powers AI partner matching and People challenges."}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
            {error}
          </div>
        )}

        {step === 1 && (
          <form onSubmit={handleStep1Submit} className="space-y-3.5">
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={account.name}
                onChange={(e) =>
                  setAccount({ ...account, name: e.target.value })
                }
                placeholder="Aarav Sharma"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Email *
              </label>
              <input
                type="email"
                required
                value={account.email}
                onChange={(e) =>
                  setAccount({ ...account, email: e.target.value })
                }
                placeholder="aarav@example.com"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Mobile Number (10 digits) *
              </label>
              <input
                type="tel"
                inputMode="numeric"
                required
                maxLength={10}
                value={account.mobile}
                onChange={(e) =>
                  setAccount({
                    ...account,
                    mobile: e.target.value.replace(/\\D/g, ""),
                  })
                }
                placeholder="9876543210"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Password (min 8 characters) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={account.password}
                onChange={(e) =>
                  setAccount({ ...account, password: e.target.value })
                }
                placeholder="Create a strong password"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                College / Company *
              </label>
              <input
                type="text"
                required
                value={account.collegeOrCompany}
                onChange={(e) =>
                  setAccount({ ...account, collegeOrCompany: e.target.value })
                }
                placeholder="IIT Delhi / Acme Corp"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Department & Year (optional)
              </label>
              <input
                type="text"
                value={account.departmentYear}
                onChange={(e) =>
                  setAccount({ ...account, departmentYear: e.target.value })
                }
                placeholder="CSE, 3rd Year"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-semibold text-sm transition"
            >
              {submitting ? "Creating Account..." : "Continue to Skills Profile"}
            </button>

            <p className="text-center text-xs text-slate-400">
              Already have an account?{" "}
              <Link to="/login" className="text-indigo-400 hover:underline">
                Log in
              </Link>
            </p>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleStep2Submit} className="space-y-5">
            <div>
              <label className="block text-xs text-slate-300 mb-2">
                Pick an Avatar
              </label>
              <div className="flex gap-2.5 flex-wrap">
                {PRESET_AVATARS.map((av) => (
                  <button
                    type="button"
                    key={av.id}
                    onClick={() => setProfile({ ...profile, avatar: av.id })}
                    className={`w-11 h-11 rounded-full flex items-center justify-center text-xl ${
                      av.bg
                    } ${
                      profile.avatar === av.id
                        ? "ring-2 ring-white ring-offset-2 ring-offset-slate-900"
                        : "opacity-70"
                    }`}
                  >
                    {av.emoji}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Primary Role *
              </label>
              <select
                required
                value={profile.role}
                onChange={(e) =>
                  setProfile({ ...profile, role: e.target.value })
                }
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

            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <label className="text-xs text-slate-300">
                  Skills (pick 3 to 10) *
                </label>
                <span className="text-xs font-mono text-indigo-300">
                  {profile.skills.length}/10
                </span>
              </div>

              <input
                type="text"
                value={skillSearch}
                onChange={(e) => setSkillSearch(e.target.value)}
                placeholder="Search skills (React, Python, Docker...)"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              />

              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-lg bg-slate-950 border border-slate-800">
                {filteredSkills.map((skill) => {
                  const selected = profile.skills.some((s) => s.name === skill);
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

              {profile.skills.length > 0 && (
                <div className="space-y-2 pt-1">
                  {profile.skills.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between gap-2 bg-slate-950 px-3 py-2 rounded-lg border border-slate-800"
                    >
                      <span className="text-xs font-medium truncate">
                        {item.name}
                      </span>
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
                Strongest Skill (from your selected skills) *
              </label>
              <select
                required
                value={profile.strongestSkill}
                onChange={(e) =>
                  setProfile({ ...profile, strongestSkill: e.target.value })
                }
                disabled={profile.skills.length === 0}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm disabled:opacity-50"
              >
                <option value="">Choose your #1 skill</option>
                {profile.skills.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name} ({s.level})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1.5">
                Interests
              </label>
              <div className="flex flex-wrap gap-1.5">
                {INTEREST_OPTIONS.map((tag) => {
                  const active = profile.interests.includes(tag);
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
                  const active = profile.lookingFor.includes(tag);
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
                <label className="text-xs text-slate-300">
                  Projects (optional, max 3)
                </label>
                {profile.projects.length < 3 && (
                  <button
                    type="button"
                    onClick={addProject}
                    className="text-xs text-indigo-400 hover:underline"
                  >
                    + Add Project
                  </button>
                )}
              </div>

              {profile.projects.map((proj, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-slate-400">
                      Project #{idx + 1}
                    </span>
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
                    onChange={(e) =>
                      updateProject(idx, "title", e.target.value)
                    }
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
                    onChange={(e) =>
                      updateProject(idx, "techUsed", e.target.value)
                    }
                    placeholder="Tech used (e.g. React, MongoDB)"
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Appearance Hint (helps partners spot you, max 100 chars)
              </label>
              <input
                type="text"
                maxLength={100}
                value={profile.appearanceHint}
                onChange={(e) =>
                  setProfile({ ...profile, appearanceHint: e.target.value })
                }
                placeholder="Blue hoodie near the coffee counter"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Fun Fact (used in People challenges)
              </label>
              <input
                type="text"
                value={profile.funFact}
                onChange={(e) =>
                  setProfile({ ...profile, funFact: e.target.value })
                }
                placeholder="I built my first website at 14"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs text-slate-300">
                Social Links (optional)
              </label>
              <input
                type="url"
                value={profile.links.github}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    links: { ...profile.links, github: e.target.value },
                  })
                }
                placeholder="https://github.com/username"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              />
              <input
                type="url"
                value={profile.links.linkedin}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    links: { ...profile.links, linkedin: e.target.value },
                  })
                }
                placeholder="https://linkedin.com/in/username"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              />
              <input
                type="url"
                value={profile.links.portfolio}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    links: { ...profile.links, portfolio: e.target.value },
                  })
                }
                placeholder="https://yourportfolio.dev"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-semibold text-sm transition"
            >
              {submitting ? "Saving Profile..." : "Save & Enter MeetupVerse"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

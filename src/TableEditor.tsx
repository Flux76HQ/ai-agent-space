import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { Agent } from './events'
import { t } from './nl'
import {
  assignment,
  look,
  maxLogoLength,
  maxProjects,
  moveMember,
  planOffice,
  tableCapacity,
  type Project,
  type Wardrobe,
} from './people'
import { Portrait } from './Portrait'

async function prepareLogo(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)
    throw Error(t.logoError)
  const image = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    for (const size of [144, 96, 64]) {
      const factor = Math.min(size / image.width, size / image.height, 1)
      canvas.width = Math.max(1, Math.round(image.width * factor))
      canvas.height = Math.max(1, Math.round(image.height * factor))
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
      const logo = canvas.toDataURL('image/png')
      if (logo.length <= maxLogoLength) return logo
    }
    throw Error(t.logoError)
  } finally {
    image.close()
  }
}

export function TableEditor({
  agents,
  draft,
  edit,
  busy,
}: {
  agents: Agent[]
  draft: Wardrobe
  edit: (next: Wardrobe) => void
  busy: (state: boolean) => void
}) {
  const projects = draft.projects ?? []
  const [selected, select] = useState(projects[0]?.id ?? 'security')
  const [name, write] = useState('')
  const [error, report] = useState('')
  const [rename, setRename] = useState('')
  const [confirm, ask] = useState(false)
  const project = projects.find((p) => p.id === selected)
  const team = selected === 'writer' ? 'writer' : 'security'
  const logo = project ? project.logo : draft.teamLogos?.[team]
  const tables = planOffice(agents, draft, t.teamTables).tables
  const members =
    project?.members ??
    tables.filter((table) => table.team === team).flatMap((table) => table.members)
  const full = members.length >= tableCapacity
  const byId = new Map(agents.map((a) => [a.id, a]))
  function choose(id: string) {
    select(id)
    setRename('')
    report('')
    ask(false)
  }
  function update(fields: Partial<Project>) {
    edit({ ...draft, projects: projects.map((p) => (p.id === selected ? { ...p, ...fields } : p)) })
    report('')
  }
  function saveLogo(value?: string) {
    if (project) update({ logo: value })
    else edit({ ...draft, teamLogos: { ...draft.teamLogos, [team]: value } })
  }
  async function upload(file: File) {
    busy(true)
    report('')
    try {
      saveLogo(await prepareLogo(file))
    } catch {
      report(t.logoError)
    } finally {
      busy(false)
    }
  }
  function submit(value: string, existing?: Project) {
    const title = value.trim()
    const names = [
      ...Object.values(t.teamTables),
      ...projects.filter((p) => p !== existing).map((p) => p.name),
    ]
    if (
      !title ||
      /\p{C}/u.test(title) ||
      names.some((n) => n.toLowerCase() === title.toLowerCase())
    )
      return report(t.tableNameError)
    if (existing) {
      update({ name: title })
      setRename('')
      return
    }
    const id = crypto.randomUUID()
    edit({ ...draft, projects: [...projects, { id, name: title, members: [] }] })
    write('')
    choose(id)
  }
  return (
    <>
      <aside>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            submit(name)
          }}
        >
          <input
            aria-label={t.newProject}
            placeholder={t.newProject}
            maxLength={48}
            value={name}
            onChange={(e) => write(e.target.value)}
          />
          <button
            className="icon"
            disabled={projects.length >= maxProjects}
            aria-label={t.createTable}
            title={t.createTable}
          >
            <Plus />
          </button>
        </form>
        <div className="studio-options">
          {projects.map((p) => (
            <button
              className="row"
              key={p.id}
              aria-pressed={selected === p.id}
              onClick={() => choose(p.id)}
            >
              {p.logo && <img src={p.logo} alt="" />}
              <span className="grow">
                {p.name}
                <small>
                  {p.manager
                    ? `${t.pjm} · ${byId.get(p.manager)?.name ?? t.missingMember}`
                    : t.noManager}
                </small>
              </span>
              <small>
                {p.members.length}/{tableCapacity}
              </small>
            </button>
          ))}
          {Object.entries(t.teamTables).map(([id, label]) => (
            <button key={id} aria-pressed={selected === id} onClick={() => choose(id)}>
              {label}
            </button>
          ))}
        </div>
      </aside>
      <section className="table-editor">
        <div className="row table-mark">
          {logo ? (
            <img src={logo} alt="" />
          ) : (
            <strong>{(project?.name ?? t.teamTables[team]).slice(0, 2).toUpperCase()}</strong>
          )}
          <div className="grow">
            <h2>{project?.name ?? t.teamTables[team]}</h2>
            <small>
              {t.projectMembers} · {members.length}
              {project && `/${tableCapacity}`}
            </small>
          </div>
        </div>
        {project && (
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              submit(rename, project)
            }}
          >
            <input
              className="grow"
              aria-label={t.projectName}
              value={rename}
              placeholder={project.name}
              maxLength={48}
              onChange={(e) => setRename(e.target.value)}
            />
            <button disabled={!rename.trim()}>{t.renameProject}</button>
          </form>
        )}
        <div className="row logo-actions">
          <label className="logo-picker">
            {t.tableLogo}
            <input
              className="sr-only"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void upload(file)
              }}
            />
          </label>
          {logo && <button onClick={() => saveLogo()}>{t.removeLogo}</button>}
        </div>
        <small>{t.logoHelp}</small>
        {error && <p role="alert">{error}</p>}
        {project && (
          <label>
            {t.tableManager}
            <select
              value={project.manager ?? ''}
              onChange={(e) => update({ manager: e.target.value || undefined })}
            >
              <option value="">{t.noManager}</option>
              {members.map((id) => (
                <option key={id} value={id}>
                  {byId.get(id)?.name ?? t.missingMember}
                </option>
              ))}
            </select>
            <small>{t.managerHelp}</small>
          </label>
        )}
        <h3>{t.projectMembers}</h3>
        <small>{project ? t.projectHelp : t.teamHelp}</small>
        <div className="table-members">
          {(project
            ? [...agents.map((a) => a.id), ...members.filter((id) => !byId.has(id))]
            : members
          ).map((id) => {
            const agent = byId.get(id)
            const person = agent && assignment(draft, agent)
            const checked = members.includes(id)
            const other = projects.find((p) => p.id !== selected && p.members.includes(id))
            return (
              <label key={id}>
                {project && (
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!checked && (full || !!other)}
                    onChange={() => edit(moveMember(draft, id, checked ? '' : selected))}
                  />
                )}
                {person && <Portrait appearance={look(id, person.style, person.grade)} />}
                <span>
                  {agent?.name ?? t.missingMember}
                  <small>{other?.name ?? agent?.role}</small>
                </span>
              </label>
            )
          })}
        </div>
        {project &&
          (confirm ? (
            <div className="row">
              <span>{t.confirmTable}</span>
              <button onClick={() => ask(false)}>{t.cancel}</button>
              <button
                onClick={() => {
                  edit({ ...draft, projects: projects.filter((p) => p !== project) })
                  choose('security')
                }}
              >
                {t.removeTable}
              </button>
            </div>
          ) : (
            <button className="row" onClick={() => ask(true)}>
              <Trash2 size={16} />
              {t.removeTable}
            </button>
          ))}
      </section>
    </>
  )
}

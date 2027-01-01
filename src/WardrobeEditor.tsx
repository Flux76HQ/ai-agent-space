import { lazy, Suspense, useMemo, useState } from 'react'
import { ArrowLeft, Check, Plus, X } from 'lucide-react'
import type { Agent } from './events'
import { useLanguage } from './i18n'
import { Portrait } from './Portrait'
import { TableEditor } from './TableEditor'
import { request } from './request'
import { deskOrder, layout } from './office/layout'
import {
  assignment,
  crowns,
  departments,
  desks,
  detectRole,
  emblems,
  glasses,
  grades,
  isOutfit,
  look,
  outfits,
  planOffice,
  moveMember,
  defaultCapacity,
  presets,
  roleStyle,
  variations,
  type Wardrobe,
  type Uniform,
} from './people'

const Preview = lazy(() => import('./office/Preview'))
type Settings = { revision: number; data: Wardrobe }
type Member = Wardrobe['members'][number]
type Props = {
  agents: Agent[]
  section: 'appearance' | 'seating'
  initial: Settings
  update: (value: Settings) => void
  close: () => void
  back: () => void
}
function Choice<K extends string>({
  label,
  values,
  names,
  value,
  select,
}: {
  label: string
  values: readonly K[]
  names: Record<K, string>
  value: K
  select: (key: K) => void
}) {
  return (
    <label>
      {label}
      <select
        value={value}
        onChange={(e) => {
          const choice = values.find((v) => v === e.target.value)
          if (choice) select(choice)
        }}
      >
        {values.map((v) => (
          <option key={v} value={v}>
            {names[v]}
          </option>
        ))}
      </select>
    </label>
  )
}

export function WardrobeEditor({ agents, section, initial, update, close, back }: Props) {
  const { t } = useLanguage()
  const title = (key: string) => (isOutfit(key) ? t.roleNames[key] : key.slice(7))
  const [draft, change] = useState(initial.data)
  const [revision, setRevision] = useState(initial.revision)
  const [status, report] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  const [newRole, write] = useState('')
  const [invalid, warn] = useState(false)
  const [role, setRole] = useState<string>('lead')
  const [person, setPerson] = useState('')
  const seating = section === 'seating'
  const [tablesOpen, showTables] = useState(false)
  const [uploading, busy] = useState(false)
  const [individual, choose] = useState(seating)
  const keys = [
    ...new Set([
      ...outfits,
      ...agents.map((a) => detectRole(a.role, a.name)),
      ...draft.roles.map((r) => r.key),
      ...draft.members.flatMap((m) => (m.role ? [m.role] : [])),
    ]),
  ]
  const labels = Object.fromEntries(keys.map((k) => [k, title(k)]))
  const { desks: order, tables } = planOffice(agents, draft, t.teamTables)
  const { deskColumns } = layout(agents.length, 0, tables)
  const current = individual ? (agents.find((a) => a.id === person) ?? agents[0]) : undefined
  const project = draft.projects?.find((p) => current && p.members.includes(current.id))
  const assigned = current ? assignment(draft, current) : undefined
  const selected = assigned?.role ?? role
  const sample = current ?? agents.find((a) => assignment(draft, a).role === role)
  const member = draft.members.find((m) => m.id === current?.id)
  const deskChoices = Math.max(
    order.length + (current && !order.includes(current.id) ? 1 : 0),
    (member?.seat ?? -1) + 1,
  )
  const style = assigned?.style ?? roleStyle(draft, role)
  const grade = assigned?.grade ?? (role === 'lead' ? 'lead' : 'medior')
  const model = useMemo(
    () => look(sample?.id ?? selected, style, grade),
    [sample?.id, selected, style, grade],
  )
  function edit(data: Wardrobe) {
    report('idle')
    change(data)
  }
  function editMember(fields: Partial<Member>) {
    if (!current) return
    edit({
      ...draft,
      members: [
        ...draft.members.filter((m) => m.id !== current.id),
        { id: current.id, ...member, ...fields },
      ],
    })
  }
  function outfit(next: Uniform) {
    if (individual) editMember({ style: next })
    else
      edit({
        ...draft,
        roles: [...draft.roles.filter((r) => r.key !== role), { key: role, style: next }],
      })
  }
  async function save() {
    report('saving')
    try {
      const value = await request<Settings>('/api/v1/wardrobe', { revision, data: draft })
      update(value)
      setRevision(value.revision)
      change(value.data)
      report('saved')
    } catch {
      report('failed')
    }
  }
  function create() {
    const name = newRole.trim()
    const id = `custom:${name}`
    if (
      !name ||
      /[\p{C}]/u.test(name) ||
      keys.some((k) => title(k).toLowerCase() === name.toLowerCase())
    )
      return warn(true)
    edit({ ...draft, roles: [...draft.roles, { key: id, style: presets.standard }] })
    setRole(id)
    write('')
    warn(false)
  }
  return (
    <div className="studio-editor">
      <div className="row editor-head">
        <button className="icon" aria-label={t.back} onClick={back}>
          <ArrowLeft />
        </button>
        <h2 className="grow">{t[section]}</h2>
        <button className="icon" aria-label={t.close} onClick={close}>
          <X />
        </button>
      </div>
      {seating && (
        <div className="row editor-tabs seating-tabs">
          <button disabled={uploading} aria-pressed={!tablesOpen} onClick={() => showTables(false)}>
            {t.employeeSettings}
          </button>
          <button disabled={uploading} aria-pressed={tablesOpen} onClick={() => showTables(true)}>
            {t.tableSettings}
          </button>
        </div>
      )}
      {tablesOpen && (
        <div className="table-scroll">
          <fieldset disabled={status === 'saving' || uploading}>
            <TableEditor agents={agents} draft={draft} edit={edit} busy={busy} />
          </fieldset>
        </div>
      )}
      <fieldset disabled={status === 'saving'} hidden={tablesOpen}>
        <aside>
          {!seating && (
            <div className="row editor-tabs">
              <button aria-pressed={!individual} onClick={() => choose(false)}>
                {t.roles}
              </button>
              <button aria-pressed={individual} onClick={() => choose(true)}>
                {t.individual}
              </button>
            </div>
          )}
          <div className="studio-options">
            {individual
              ? agents.map((a) => {
                  const item = assignment(draft, a)
                  const table = tables.find((table) => table.members.includes(a.id))
                  return (
                    <button
                      className="row"
                      key={a.id}
                      aria-pressed={a.id === current?.id}
                      onClick={() => setPerson(a.id)}
                    >
                      <Portrait appearance={look(a.id, item.style, item.grade)} />
                      <span className="grow">
                        {a.name}
                        <small>
                          {title(item.role)} · {table?.name ?? t.deskNumber(order.indexOf(a.id))}
                          {table?.manager === a.id && ` · ${t.pjm}`}
                        </small>
                      </span>
                    </button>
                  )
                })
              : keys.map((k) => {
                  const item = roleStyle(draft, k)
                  return (
                    <button
                      className="row"
                      key={k}
                      aria-pressed={k === selected}
                      onClick={() => setRole(k)}
                    >
                      <Portrait appearance={look(k, item)} />
                      <span className="grow">
                        {title(k)}
                        <small>
                          {t.outfitNames[item.outfit]} · {t.departmentNames[item.department]}
                        </small>
                      </span>
                      <span className="count">
                        {agents.filter((a) => assignment(draft, a).role === k).length}
                      </span>
                    </button>
                  )
                })}
          </div>
          {!individual && (
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault()
                create()
              }}
            >
              <input
                className="grow"
                value={newRole}
                placeholder={t.newRole}
                aria-label={t.newRole}
                maxLength={60}
                onChange={(e) => {
                  write(e.target.value)
                  warn(false)
                }}
              />
              <button className="icon" aria-label={t.createRole}>
                <Plus />
              </button>
            </form>
          )}
          {invalid && <small role="alert">{t.roleExists}</small>}
        </aside>
        {individual && !current ? (
          <p>{t.empty}</p>
        ) : (
          <section>
            <div className="editor-intro">
              <h2>{current?.name ?? title(role)}</h2>
              <small>
                {seating ? t.seatHint : selected === 'visitor' ? t.guestHelp : t.roleHelp}
              </small>
            </div>
            {seating ? (
              <div
                className="seat-plan"
                style={{ gridTemplateColumns: `repeat(${deskColumns}, minmax(70px, 1fr))` }}
              >
                {order.map((id, i) => {
                  const a = agents.find((item) => item.id === id)!
                  const item = assignment(draft, a)
                  const cell = deskOrder(i, deskColumns)
                  return (
                    <button
                      key={id}
                      style={{
                        gridColumn: (cell % deskColumns) + 1,
                        gridRow: Math.floor(cell / deskColumns) + 1,
                      }}
                      aria-pressed={current?.id === id}
                      onClick={() => setPerson(id)}
                    >
                      <small>
                        {t.deskNumber(i)}
                        {item.seat === i ? ' · ✓' : ''}
                      </small>
                      <Portrait appearance={look(id, item.style, item.grade)} />
                      <strong>{a.name}</strong>
                      <small>{t.departmentNames[item.style.department]}</small>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="studio-preview">
                <Suspense fallback={<Portrait appearance={model} />}>
                  <Preview appearance={model} />
                </Suspense>
              </div>
            )}
            <div className="style-fields">
              {current && (
                <>
                  <label>
                    {t.changeRole}
                    <select
                      value={member?.role ?? ''}
                      onChange={(e) => editMember({ role: e.target.value || undefined })}
                    >
                      <option value="">
                        {t.auto} · {title(detectRole(current.role, current.name))}
                      </option>
                      {keys.map((k) => (
                        <option key={k} value={k}>
                          {labels[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {seating ? (
                    <>
                      <label>
                        {t.projectTable}
                        <select
                          value={project?.id ?? ''}
                          onChange={(e) => edit(moveMember(draft, current.id, e.target.value))}
                        >
                          <option value="">{t.homeTable}</option>
                          {draft.projects?.map((p) => (
                            <option
                              key={p.id}
                              value={p.id}
                              disabled={
                                p.id !== project?.id &&
                                p.members.length >= (p.capacity ?? defaultCapacity)
                              }
                            >
                              {p.name} · {p.members.length}/{p.capacity ?? defaultCapacity}
                              {p.members.length >= (p.capacity ?? defaultCapacity) &&
                                ` · ${t.tableFull}`}
                            </option>
                          ))}
                        </select>
                        {!draft.projects?.length && <small>{t.noTable}</small>}
                      </label>
                      <label>
                        {t.fixedDesk}
                        <select
                          disabled={!!project}
                          value={member?.seat ?? ''}
                          onChange={(e) =>
                            editMember({
                              seat: e.target.value === '' ? undefined : Number(e.target.value),
                            })
                          }
                        >
                          <option value="">{t.auto}</option>
                          {Array.from({ length: deskChoices }, (_, i) => (
                            <option
                              key={i}
                              value={i}
                              disabled={draft.members.some(
                                (m) => m.id !== current.id && m.seat === i,
                              )}
                            >
                              {t.deskNumber(i)}
                            </option>
                          ))}
                        </select>
                        {project && member?.seat !== undefined && <small>{t.deskReserved}</small>}
                      </label>
                    </>
                  ) : (
                    <>
                      <Choice
                        label={t.grade}
                        values={grades}
                        names={t.levelNames}
                        value={grade}
                        select={(grade) => editMember({ grade })}
                      />
                      <label className="override">
                        <input
                          type="checkbox"
                          checked={!!member?.style}
                          onChange={(e) =>
                            editMember({ style: e.target.checked ? style : undefined })
                          }
                        />
                        {t.personalStyle}
                      </label>
                    </>
                  )}
                </>
              )}
              {!seating && (!current || member?.style) && (
                <>
                  <Choice
                    label={t.outfit}
                    values={outfits}
                    names={t.outfitNames}
                    value={style.outfit}
                    select={(key) =>
                      outfit({
                        ...presets[key],
                        department: style.department,
                        desk: style.desk,
                      })
                    }
                  />
                  <Choice
                    label={t.department}
                    values={departments}
                    names={t.departmentNames}
                    value={style.department}
                    select={(department) => outfit({ ...style, department })}
                  />
                  <label>
                    {t.primaryColor}
                    <input
                      type="color"
                      value={style.paint}
                      onChange={(e) => outfit({ ...style, paint: e.target.value })}
                    />
                  </label>
                  <label>
                    {t.accentColor}
                    <input
                      type="color"
                      value={style.accent}
                      onChange={(e) => outfit({ ...style, accent: e.target.value })}
                    />
                  </label>
                  <Choice
                    label={t.headgear}
                    values={crowns}
                    names={t.headNames}
                    value={style.crown}
                    select={(crown) => outfit({ ...style, crown })}
                  />
                  <Choice
                    label={t.glasses}
                    values={glasses}
                    names={t.glassesNames}
                    value={style.glasses}
                    select={(glasses) => outfit({ ...style, glasses })}
                  />
                  <Choice
                    label={t.emblem}
                    values={emblems}
                    names={t.emblemNames}
                    value={style.emblem}
                    select={(emblem) => outfit({ ...style, emblem })}
                  />
                  <Choice
                    label={t.variation}
                    values={variations}
                    names={t.variationNames}
                    value={style.variation}
                    select={(variation) => outfit({ ...style, variation })}
                  />
                  <Choice
                    label={t.deskType}
                    values={desks}
                    names={t.deskNames}
                    value={style.desk}
                    select={(desk) => outfit({ ...style, desk })}
                  />
                  <button
                    onClick={() =>
                      outfit(
                        current
                          ? roleStyle(draft, selected)
                          : presets[isOutfit(role) ? role : 'standard'],
                      )
                    }
                  >
                    {t.resetStyle}
                  </button>
                </>
              )}
            </div>
          </section>
        )}
      </fieldset>
      <div className="row editor-bottom">
        <span className="grow" role="status">
          {uploading
            ? t.logoLoading
            : status === 'failed'
              ? t.saveFailed
              : status === 'saved'
                ? t.saved
                : ''}
        </span>
        <button
          className="row"
          disabled={uploading || status === 'saving' || status === 'saved'}
          onClick={() => void save()}
        >
          <Check size={17} />
          {t.save}
        </button>
      </div>
    </div>
  )
}

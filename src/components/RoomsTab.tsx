import { useState } from 'react';
import { exportRooms, formatAvailability, importRooms, mergeByKey, parseAvailability, TEMPLATES } from '../csv';
import { newId } from '../defaults';
import { ask } from '../dialog';
import { downloadText, pickTextFile } from '../files';
import type { AppData, Room } from '../types';
import { CommitInput, Empty, ImportNotice, NumberInput, Toolbar, type ImportReport } from './common';

interface Props {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
}

export function RoomsTab({ data, update }: Props) {
  const [report, setReport] = useState<ImportReport | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const setRoom = (id: string, patch: Partial<Room>) =>
    update((d) => ({ ...d, rooms: d.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));

  const onImport = async () => {
    const file = await pickTextFile('.csv,text/csv');
    if (!file) return;
    const { items, errors } = importRooms(file.text, data.settings);
    update((d) => ({ ...d, rooms: mergeByKey(d.rooms, items, (r) => r.name) }));
    setReport({ added: items.length, errors, file: file.name });
  };

  const types = [...new Set(data.rooms.map((r) => r.type))];

  return (
    <section>
      <div className="section-head">
        <div>
          <h2>Rooms</h2>
          <p className="muted">
            {data.rooms.length} rooms
            {types.length > 0 && ` · types: ${types.map((t) => `${t} (${data.rooms.filter((r) => r.type === t).length})`).join(', ')}`}
          </p>
        </div>
        <Toolbar>
          <button onClick={onImport}>Import CSV</button>
          <button onClick={() => downloadText(TEMPLATES.rooms, 'rooms-template.csv')}>Template</button>
          <button disabled={!data.rooms.length} onClick={() => downloadText(exportRooms(data.rooms), 'rooms.csv')}>
            Export CSV
          </button>
          <button
            className="danger-ghost"
            disabled={!data.rooms.length}
            onClick={async () => (await ask('Remove all rooms?', 'Remove all')) && update((d) => ({ ...d, rooms: [] }))}
          >
            Clear
          </button>
          <button
            className="primary"
            onClick={() =>
              update((d) => ({
                ...d,
                rooms: [...d.rooms, { id: newId(), name: '', type: types[0] ?? 'Lecture', capacity: null, availability: [] }],
              }))
            }
          >
            + Add room
          </button>
        </Toolbar>
      </div>
      <ImportNotice report={report} onClose={() => setReport(null)} />
      <p className="hint">
        CSV columns: <code>room, type, capacity, days, start, end</code>. Use one row per availability block and repeat
        the room name for more blocks (e.g. mornings and evenings only). Leave days/start/end blank for a room that is
        always available. Room <strong>type</strong> must match the subject's room type (e.g. Lecture, Lab).
      </p>
      {data.rooms.length === 0 ? (
        <Empty>No rooms yet. Import a CSV, or add them one by one.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="grid-table">
            <thead>
              <tr>
                <th>Room</th>
                <th>Type</th>
                <th>Capacity</th>
                <th>
                  Availability <span className="muted small">(e.g. Mon-Fri 7:00 AM-5:00 PM, Sat 7:00 AM-12:00 PM)</span>
                </th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.rooms.map((r) => (
                <tr key={r.id}>
                  <td>
                    <CommitInput className="w-code" value={r.name} onCommit={(v) => setRoom(r.id, { name: v.trim() })} />
                  </td>
                  <td>
                    <CommitInput className="w-type" value={r.type} onCommit={(v) => setRoom(r.id, { type: v.trim() })} />
                  </td>
                  <td>
                    <NumberInput value={r.capacity} onChange={(v) => setRoom(r.id, { capacity: v })} />
                  </td>
                  <td>
                    <CommitInput
                      className={`w-avail ${errors[r.id] ? 'invalid' : ''}`}
                      value={formatAvailability(r.availability)}
                      placeholder="Always available (all school hours)"
                      onCommit={(v) => {
                        const { blocks, error } = parseAvailability(v, data.settings);
                        setErrors((e) => ({ ...e, [r.id]: error ?? '' }));
                        if (!error) setRoom(r.id, { availability: blocks });
                      }}
                    />
                    {errors[r.id] && <div className="bad small">{errors[r.id]}</div>}
                  </td>
                  <td>
                    <button
                      className="icon"
                      title="Remove"
                      onClick={() => update((d) => ({ ...d, rooms: d.rooms.filter((x) => x.id !== r.id) }))}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

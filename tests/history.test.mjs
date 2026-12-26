import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { isProfileDriver, resolveDriverCode } from '../src/lib/teams.ts'

const directory = new URL('../data/history/', import.meta.url)
const read = async year => JSON.parse(gunzipSync(await readFile(new URL(`${year}.json.gz`, directory))).toString('utf8'))

test('pinned historical archive has the complete racing calendar and valid result identities', async () => {
  const metadata = JSON.parse(await readFile(new URL('source.json', directory), 'utf8'))
  assert.equal(metadata.release, 'v2026.23.0')
  let races = 0, entries = 0, qualifying = 0, sprints = 0
  const layoutIds = new Set()
  for (let year = metadata.firstYear; year <= metadata.lastYear; year++) {
    const data = await read(year)
    assert.equal(data.season, year)
    assert.ok(data.races.length && data.drivers.length)
    assert.equal(new Set(data.races.map(entry => entry.race.round)).size, data.races.length)
    for (const entry of data.races) {
      assert.equal(entry.race.season, String(year))
      assert.ok(entry.Results.length)
      assert.ok(entry.Results.every(result => result.Driver.driverId && result.Constructor.constructorId))
      // OpenF1 uses a car number within one session. Earlier races include shared drives.
      if (year >= 2023) {
        const numbers = new Set()
        for (const result of entry.Results) {
          assert.ok(!numbers.has(result.number), `${year} round ${entry.race.round} #${result.number}`)
          numbers.add(result.number)
        }
      }
      const layout = entry.race.layout
      assert.ok(layout.id && [layout.lengthKm, layout.turns, layout.laps, layout.distanceKm].every(value => Number.isFinite(value) && value > 0))
      layoutIds.add(layout.id)
      entries += entry.Results.length
      qualifying += entry.QualifyingResults.length
      sprints += entry.SprintResults.length
    }
    races += data.races.length
  }
  assert.equal(races, 1172)
  assert.equal(entries, 27797)
  assert.equal(qualifying, 27214)
  assert.equal(sprints, 612)
  assert.equal(layoutIds.size, 160)
  for (const id of layoutIds) {
    const geometry = JSON.parse(await readFile(new URL(`../public/circuit-layouts/${id}.json`, import.meta.url), 'utf8'))
    assert.match(geometry.path, /^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+$/)
    if (geometry.transform !== null) assert.match(geometry.transform, /^translate\([-+\d.eE,\s]+\)$/)
  }
})

test('shared numbers, champions and team changes use the recorded driver and race', async () => {
  const expected = [
    [2022, 'sebastian-vettel', '5', 'Aston Martin'],
    [2024, 'daniel-ricciardo', '3', 'RB'],
    [2024, 'max-verstappen', '1', 'Red Bull'],
    [2024, 'lewis-hamilton', '44', 'Mercedes'],
    [2025, 'lewis-hamilton', '44', 'Ferrari'],
    [2025, 'gabriel-bortoleto', '5', 'Kick Sauber'],
    [2026, 'gabriel-bortoleto', '5', 'Audi'],
    [2026, 'max-verstappen', '3', 'Red Bull'],
    [2026, 'lando-norris', '1', 'McLaren'],
  ]
  for (const [year, id, number, team] of expected) {
    const season = await read(year)
    const entries = season.races.flatMap(race => race.Results.filter(result => result.Driver.driverId === id))
    assert.ok(entries.length)
    assert.ok(entries.every(result => result.number === number && result.Constructor.name === team))
  }
  const first = await read(1950)
  const shared = first.races[0].Results.filter(result => result.number === '10')
  assert.deepEqual(new Set(shared.map(result => result.Driver.driverId)), new Set(['joe-fry', 'brian-shawe-taylor']))
})

test('archive retains early records and applies current driver identity without abbreviation collisions', async () => {
  const first = await read(1950)
  assert.equal(first.races.length, 7)
  assert.equal(first.races[0].Results[0].Driver.driverId, 'nino-farina')
  assert.equal(first.races[0].race.layout.id, 'silverstone-1')
  assert.equal(first.races[0].race.layout.lengthKm, 4.649)
  assert.equal(first.constructors.length, 0)
  const latest = await read(2026)
  assert.equal(latest.races.length, 23)
  assert.notEqual(latest.races.find(entry => entry.race.Circuit.circuitId === 'silverstone').race.layout.id, first.races[0].race.layout.id)
  const antonelli = resolveDriverCode(latest.drivers, 'ANT')
  assert.equal(antonelli.Driver.driverId, 'kimi-antonelli')
  assert.equal(antonelli.points, '442')
  assert.equal(antonelli.Driver.careerWins, 10)
  assert.equal(antonelli.Driver.careerPoles, 7)
  const unrelated = { Driver: { ...antonelli.Driver, driverId: 'unrelated-driver', code: 'ANT', profileCode: null } }
  assert.equal(isProfileDriver(unrelated.Driver, 'ANT'), false)
  assert.equal(resolveDriverCode([unrelated, antonelli], 'ANT'), antonelli)
  assert.equal(resolveDriverCode([unrelated], 'ANT'), undefined)
  assert.ok(latest.races.at(-1).Results.some(result => result.points === null))
  assert.ok(latest.races.at(-1).QualifyingResults.some(result => result.Q3))
  assert.ok(latest.races.some(entry => entry.SprintResults.length > 0))
})

import { formatSigned } from '../formatSigned'
import { isTreeId } from '../treeIds'
import type { Messages } from './messages'

const need: Messages['need'] = {
  hunger: 'Fullness',
  thirst: 'Hydration',
  energy: 'Energy',
  social: 'Company',
}

const trait: Messages['trait'] = {
  curiosity: 'Curiosity',
  sociability: 'Sociability',
  diligence: 'Diligence',
  caution: 'Caution',
  courage: 'Courage',
  generosity: 'Generosity',
  patience: 'Patience',
}

const cause: Messages['cause'] = {
  old_age: 'old age',
  hunger: 'starvation',
  thirst: 'dehydration',
  wolf: 'wolf',
  removed: 'removed by the Creator',
}

const sex: Messages['sex'] = {
  male: 'Male',
  female: 'Female',
}

// Full phrases with their article, so sentences read as English.
const found = { water: 'a water source', food: 'a food bush', shelter: 'a shelter' } as const

const deathPhrase: Messages['cause'] = {
  old_age: 'died of old age',
  hunger: 'starved to death',
  thirst: 'died of thirst',
  wolf: 'was killed by a wolf',
  removed: 'was removed by the Creator',
}

/**
 * Picks the singular or plural word.
 *
 * @param count - How many.
 * @param word - The singular word.
 * @returns The count with the word.
 */
function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

const event: Messages['event'] = {
  'human.need_critical': (e, name) => `${name(e.actors[0])} is in a critical state: ${need[e.data.need]}`,
  'human.discovered': (e, name) => `${name(e.actors[0])} discovered ${found[e.data.what]}`,
  'human.ate': (e, name) => `${name(e.actors[0])} ate (${need.hunger} ${Math.round(e.data.hunger)})`,
  'human.drank': (e, name) => `${name(e.actors[0])} drank water (${need.thirst} ${Math.round(e.data.thirst)})`,
  'human.rested': (e, name) => `${name(e.actors[0])} finished resting (${e.data.sheltered ? 'in a shelter' : 'outside'})`,
  'human.found_empty': (e, name) =>
    isTreeId(e.data.placeId) ? `${name(e.actors[0])} found a tree with no wood left` : `${name(e.actors[0])} found a food bush with no food left`,
  'human.met': (e, name) => `${name(e.actors[0])} met ${name(e.actors[1])}`,
  'human.invited': (e, name) => `${name(e.actors[0])} invited ${name(e.actors[1])} to chat`,
  'human.declined': (e, name) => `${name(e.actors[0])} declined to chat with ${name(e.actors[1])}`,
  'human.conversation_started': (e, name) => `${name(e.actors[0])} started talking with ${name(e.actors[1])}`,
  'human.shared_knowledge': (e, name) => `${name(e.actors[0])} told ${name(e.actors[1])} about ${found[e.data.what]}`,
  'human.confirmed_knowledge': (e, name) => `${name(e.actors[0])} found ${found[e.data.what]}, as ${name(e.actors[1])} said`,
  'human.conversed': (e, name) => {
    const ending = e.data.completed ? '' : ' before being interrupted'
    return `${name(e.actors[0])} talked with ${name(e.actors[1])} for ${plural(e.data.ticks, 'minute')}${ending}`
  },
  'human.shared_food': (e, name) => `${name(e.actors[0])} gave food to ${name(e.actors[1])}`,
  'human.shelter_granted': (e, name) => `${name(e.actors[0])} let ${name(e.actors[1])} stay in the shelter`,
  'human.shelter_refused': (e, name) => `${name(e.actors[0])} refused to let ${name(e.actors[1])} stay in the shelter`,
  'human.shelter_turned_away': (e, name) => `${name(e.actors[0])} could not enter a full shelter`,
  'human.hunted': (e, name) => `${name(e.actors[0])} hunted a deer`,
  'human.attacked': (e, name) => `${name(e.actors[0])} was attacked by a wolf, health left ${Math.max(0, Math.round(e.data.hp))}`,
  'human.born': (e, name) => `${name(e.actors[0])} was born (mother ${name(e.actors[1])}, father ${name(e.actors[2])})`,
  'human.died': (e, name) => `${name(e.actors[0])} ${deathPhrase[e.data.cause]}, age ${plural(e.data.ageDays, 'day')}`,
  'world.extinct': () => 'No inhabitants are left',
  'structure.built': (e, name) => `${name(e.actors[0])} finished a new shelter`,
  'creator.food_placed': (e) => `The Creator placed a food bush at (${e.data.pos.x}, ${e.data.pos.y})`,
  'creator.food_set': (e) => `The Creator changed the food in a bush from ${e.data.from} to ${e.data.to}`,
  'creator.human_moved': (e, name) => `The Creator moved ${name(e.actors[0])} to (${e.data.to.x}, ${e.data.to.y})`,
  'creator.need_set': (e, name) => `The Creator set ${name(e.actors[0])}'s ${need[e.data.need]} to ${e.data.to}`,
  'creator.human_added': (e, name) => `The Creator added ${name(e.actors[0])} at (${e.data.pos.x}, ${e.data.pos.y})`,
  'creator.human_removed': (e, name) => `The Creator removed ${name(e.actors[0])} from the world`,
  'creator.trait_set': (e, name) => `The Creator set ${name(e.actors[0])}'s ${trait[e.data.trait]} to ${e.data.to}`,
}

const experience: Messages['experience'] = {
  discovered: (x) => `Discovered ${found[x.what]}`,
  ate: () => 'Ate',
  drank: () => 'Drank water',
  found_empty: (x) => (isTreeId(x.placeId) ? 'Found a tree out of wood' : 'Found a food bush empty'),
  hunted: () => 'Hunted a deer',
  attacked: () => 'Attacked by a wolf',
  heard: (x, name) => `Heard from ${name(x.fromId)} that there is ${found[x.what]}`,
  heard_confirmed: (x, name) => `Found ${found[x.what]}, as ${name(x.fromId)} said`,
  heard_wrong: (x, name) => `Did not find ${found[x.what]} that ${name(x.fromId)} mentioned`,
  conversed: (x, name) => `Talked with ${name(x.withId)} (affinity ${formatSigned(x.affinityChange)})`,
  declined: (x, name) => `Declined to chat with ${name(x.withId)}`,
  was_declined: (x, name) => `${name(x.withId)} declined to chat`,
  gave_food: (x, name) => `Gave food to ${name(x.withId)}`,
  received_food: (x, name) => `Received food from ${name(x.withId)}`,
  granted_shelter: (x, name) => `Let ${name(x.withId)} stay in the shelter`,
  was_granted_shelter: (x, name) => `${name(x.withId)} allowed a stay in the shelter`,
  refused_shelter: (x, name) => `Refused to let ${name(x.withId)} stay in the shelter`,
  was_refused_shelter: (x, name) => `${name(x.withId)} refused a stay in the shelter`,
  child_born: (x, name) => `Had a child named ${name(x.withId)}`,
}

/** English. */
export const en: Messages = {
  archetype: {
    explorer: 'Explorer',
    settler: 'Settler',
    social: 'Socializer',
    hunter: 'Hunter',
    caretaker: 'Caretaker',
    loner: 'Loner',
  },
  cause,
  sex,
  need,
  trait,
  activity: {
    idle: 'Idle',
    explore: 'Exploring',
    gather: 'Gathering food',
    gather_wood: 'Chopping wood',
    eat: 'Eating',
    drink: 'Drinking',
    rest: 'Resting',
    socialize: 'Going to chat',
    converse: 'Talking',
    share_food: 'Bringing food',
    hunt: 'Hunting deer',
    build: 'Building a shelter',
  },
  discovery: { water: 'water source', food: 'food bush', shelter: 'shelter' },
  problem: {
    unknown_command: 'Unknown command',
    population_off: 'This world has no population system',
    population_full: 'The population is full',
    bad_choice: 'Invalid sex or personality',
    out_of_map: 'Outside the map',
    not_grass: 'Must be grass',
    outside_base: 'Cannot be reached from the first shelter',
    in_shelter: 'Inside a shelter',
    shelter_entry: 'In front of a shelter door',
    occupied: 'A food bush is already here',
    bush_crowded: 'All 8 tiles around a bush must be empty grass',
    someone_there: 'A person or an animal is standing there',
    unknown_resource: 'Bush not found',
    not_food: 'Not a food bush',
    unknown_human: 'Character not found',
    unknown_need: 'Unknown need',
    unknown_trait: 'Unknown trait',
    out_of_range: 'Value is out of range',
    no_human: 'Select a character first',
  },
  date: (day, clock) => `Day ${day} ${clock}`,
  lastAttack: {
    minutes: (count) => `Last bitten by a wolf ${plural(count, 'minute')} ago`,
    hours: (count) => `Last bitten by a wolf ${plural(count, 'hour')} ago`,
    days: (count) => `Last bitten by a wolf ${plural(count, 'day')} ago`,
  },
  inspector: {
    tab: { needs: 'Needs', knowledge: 'Knowledge', personality: 'Personality', relationships: 'Relations', experiences: 'Experiences' },
    tabListLabel: 'Character information',
    summaryLabel: 'Character summary',
    pickHint: 'Pick a character with the buttons above or click on the map',
    followCamera: 'Follow camera',
    identitySex: (value) => sex[value],
    identityAge: (days, generation) => `Age ${plural(days, 'day')} · Generation ${generation}`,
    parents: (mother, father) => `Mother ${mother} · Father ${father}`,
    activity: 'Doing',
    walking: ' (walking there)',
    urgent: 'Urgent',
    foodCarried: 'Food carried',
    woodCarried: 'Wood carried',
    alarmed: ' · Watching for wolves',
    heardNothing: 'Has not heard anything yet',
    heardFrom: 'from',
    known: 'Known',
    unknown: 'Not yet known',
    explored: 'Map explored',
    water: 'Water source',
    knownShelters: 'Known shelters',
    knownBushes: 'Known food bushes',
    heardGroup: 'Heard',
    critical: 'Critical',
    health: 'Health',
    metNobody: 'Has not met anyone yet',
    affinity: 'Affinity (-100 to 100)',
    familiarity: 'Familiarity (0 to 100)',
    lastContact: 'Last contact',
    never: 'Never',
    lastSeen: 'Last seen',
    noExperiences: 'No experiences yet',
    actsLike: (value) => `Now behaving like: ${value}`,
    departed: (name) => `${name} (dead)`,
    departedSex: (value, generation) => `${sex[value]} · Generation ${generation}`,
    departedParents: (mother, father) => `Mother ${mother} · Father ${father}`,
    died: 'Died',
    departedAge: (days) => `age ${plural(days, 'day')}`,
  },
  log: {
    group: { body: 'Body', social: 'Social', life: 'Life', creator: 'Creator' },
    filterLabel: 'Filter events by group',
    selected: 'Selected',
    empty: 'No events yet',
    emptyGroup: 'No events in the selected groups',
  },
  event,
  experience,
}

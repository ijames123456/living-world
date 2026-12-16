import { fuzzCommands } from './commandInvariants'

fuzzCommands(Array.from({ length: 10 }, (_, i) => i + 11))

import frappePreset from 'frappe-ui/tailwind'

export default {
  presets: [frappePreset],
  content: [
    './index.html',
    './src/**/*.{vue,ts}',
    './node_modules/frappe-ui/src/**/*.{vue,js,ts}',
  ],
  theme: {
    extend: {},
  },
}

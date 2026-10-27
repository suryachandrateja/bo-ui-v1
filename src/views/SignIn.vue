<script setup lang="ts">
import { ref } from 'vue'

import Btn from '../components/ui/Btn.vue'
import { useSession } from '../stores/session'

const session = useSession()
const usr = ref('Administrator')
const pwd = ref('')
const busy = ref(false)

async function submit() {
  busy.value = true
  try {
    await session.signIn(usr.value, pwd.value)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="entry">
    <div class="entry__card">
      <span class="entry__mark" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M5 17.5V9.8c0-.8.5-1.5 1.2-1.8l10-3.8c1.3-.5 2.8.5 2.8 1.9v7.4c0 .8-.5 1.5-1.2 1.8l-10 4c-1.3.5-2.8-.5-2.8-1.8Z" />
          <path d="m8.7 9.1 6.7 5.9M15.4 6.3l-6.7 10" />
        </svg>
      </span>
      <p class="eyebrow">Ledger</p>
      <h1>Sign in</h1>

      <form class="entry__form" @submit.prevent="submit">
        <label>
          <span class="eyebrow">User</span>
          <input v-model="usr" autocomplete="username" required />
        </label>
        <label>
          <span class="eyebrow">Password</span>
          <input v-model="pwd" type="password" autocomplete="current-password" required />
        </label>

        <p v-if="session.error" class="entry__error" role="alert">{{ session.error }}</p>

        <Btn type="submit" variant="primary" :loading="busy">Sign in</Btn>
      </form>
    </div>
  </div>
</template>

<style scoped>
.entry {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  background:
    radial-gradient(circle at 18% 12%, color-mix(in srgb, var(--accent) 12%, transparent), transparent 26%),
    radial-gradient(circle at 84% 78%, color-mix(in srgb, var(--warm) 10%, transparent), transparent 28%),
    var(--ground);
}

.entry__card {
  width: 100%;
  max-width: 420px;
  padding: 36px;
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.entry__mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: var(--radius);
  background: var(--brand);
  color: #fff;
  margin-bottom: 18px;
}

.entry__mark svg {
  width: 21px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.entry__card h1 {
  font-size: 26px;
  margin-top: 5px;
  letter-spacing: -0.02em;
}

.entry__form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 24px;
}

.entry__form label {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.entry__form input {
  min-height: 42px;
  padding: 9px 11px;
  border-radius: var(--radius);
  border: 1px solid var(--rule-strong);
  background: var(--ground);
  font-size: 13px;
}

.entry__error {
  font-size: 12.5px;
  color: var(--block);
  padding: 9px 11px;
  border-radius: var(--radius);
  background: var(--block-wash);
  border: 1px solid var(--block-rule);
}

</style>

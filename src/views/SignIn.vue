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
      <span class="entry__mark" aria-hidden="true">◈</span>
      <p class="eyebrow">Semantic management plane</p>
      <h1>Control Plane</h1>
      <p class="entry__lede">
        Products, Offers, Programs and Pricing — governed as versioned contracts rather than records.
      </p>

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

      <p class="entry__note">Access is governed by your assigned capabilities and their business scope.</p>
    </div>
  </div>
</template>

<style scoped>
.entry {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
}

.entry__card {
  width: 100%;
  max-width: 380px;
  padding: 32px;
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
  background: var(--layer-kind);
  color: var(--surface);
  font-size: 15px;
  margin-bottom: 18px;
}

.entry__card h1 {
  font-size: 24px;
  margin-top: 5px;
  letter-spacing: -0.02em;
}

.entry__lede {
  margin-top: 8px;
  font-size: 13px;
  color: var(--ink-soft);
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
  padding: 8px 11px;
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

.entry__note {
  margin-top: 18px;
  font-size: 11.5px;
  color: var(--ink-faint);
}
</style>

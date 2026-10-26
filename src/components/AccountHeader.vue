<script setup lang="ts">
import type { AccountState } from '../types/addon'
import BrandLogo from './BrandLogo.vue'

defineProps<{
  account: Readonly<AccountState>
}>()

defineEmits<{
  signIn: []
  signOut: []
}>()
</script>

<template>
  <header class="account-header">
    <div class="brand-mark" aria-hidden="true">
      <BrandLogo />
    </div>
    <div class="brand-copy">
      <span class="eyebrow">Extensão Chrome</span>
      <strong>SAC24 Assistente</strong>
    </div>

    <div v-if="account.status === 'ready' && account.profile" class="account-profile">
      <span class="avatar" aria-hidden="true">{{ account.profile.name.charAt(0) }}</span>
      <div class="profile-copy">
        <strong>{{ account.profile.name }}</strong>
        <span>{{ account.profile.email }}</span>
      </div>
      <button class="text-button" type="button" @click="$emit('signOut')">Sair</button>
    </div>
    <button
      v-else
      class="primary-button account-button"
      type="button"
      :disabled="account.status === 'loading'"
      @click="$emit('signIn')"
    >
      {{ account.status === 'loading' ? 'Conectando...' : 'Entrar com Google' }}
    </button>
    <p v-if="account.error" class="inline-error" role="alert">{{ account.error }}</p>
  </header>
</template>

<style scoped>
.account-header {
  display: grid;
  grid-template-columns: 40px 1fr;
  gap: 10px 12px;
  padding: 18px;
  color: var(--ink-inverse);
  background: var(--navy);
  border-bottom: 3px solid var(--signal);
}

.brand-mark {
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
  padding: 6px;
  color: var(--navy);
  background: var(--signal);
  border-radius: 4px 14px 4px 4px;
}

.brand-copy {
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.brand-copy strong {
  font-family: var(--font-display);
  font-size: 1rem;
  letter-spacing: -0.01em;
}

.eyebrow {
  color: #98a9ba;
  font-size: var(--fs-2xs);
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.account-button,
.account-profile,
.inline-error {
  grid-column: 1 / -1;
}

.account-profile {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  gap: 9px;
  align-items: center;
  padding-top: 6px;
}

.avatar {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  color: var(--navy);
  font-weight: 800;
  background: #dce7ed;
  border-radius: 50%;
}

.profile-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.profile-copy strong,
.profile-copy span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-copy strong {
  font-size: var(--fs-xs);
}

.profile-copy span {
  color: #a9b7c4;
  font-size: var(--fs-2xs);
}

.text-button {
  min-height: 32px;
  padding: 5px 8px;
  color: #c6d2dd;
  font-size: var(--fs-xs);
  background: transparent;
  border: 0;
}

.inline-error {
  margin: 0;
  color: #ffb7ae;
  font-size: var(--fs-xs);
}
</style>

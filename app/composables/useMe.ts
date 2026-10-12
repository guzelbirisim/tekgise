// What the server knows about this browser: its device-link code and whether it may make corrections.
export function useMe() {
  const me = useState<{ code: string, admin: boolean } | null>('me', () => null)
  async function refresh() { me.value = await $fetch('/api/me') }
  onMounted(() => { if (!me.value) refresh() })
  return { me, refresh, admin: computed(() => !!me.value?.admin) }
}

<script setup lang="ts">
export interface CardEvent {
  id: string, title: string, cat: string, sub?: string | null, city: string | null, venue: string, image: string | null
  sessions: number, priceMin: number | null, sellers: string, soldOut: number, nextStart: string, inRange?: number
  saving?: number | null, ongoing?: number
  /** Other dates and cities of the same show, when the list shows it once. */
  others?: number, actName?: string | null
}

const props = defineProps<{ event: CardEvent, showDay?: boolean, hideCity?: boolean, eager?: boolean, othersTo?: object }>()
const favorites = useFavorites()

const sellers = computed(() => props.event.sellers.split(',').filter(Boolean))
const sellerText = computed(() => (sellers.value.length > 1 ? `${sellers.value.length} satıcı` : SELLER_NAMES[sellers.value[0]!] ?? ''))
const moreDates = computed(() => props.event.sessions - 1)
const saved = computed(() => favorites.has(props.event.id))
</script>

<template>
  <article class="card" :class="{ sold: event.soldOut }">
    <NuxtLink :to="eventPath(event)" class="link" :aria-label="event.title">
      <Poster :src="event.image" :cat="event.cat" :alt="event.title" :eager="eager">
        <span class="when tabular">
          <template v-if="showDay">{{ dayNumber(event.nextStart) }} {{ monthShort(event.nextStart) }}</template>
          <template v-else>{{ timeOf(event.nextStart) }}</template>
        </span>
        <span v-if="event.city && !hideCity" class="city"><Icon name="ph:map-pin-fill" />{{ event.city }}</span>
      </Poster>

      <!-- The price is printed on a ticket stub, torn off the bottom of the poster. -->
      <div class="stub">
        <template v-if="event.soldOut">
          <span class="price">Tükendi</span>
          <span class="sellers">{{ sellerText }}</span>
        </template>
        <template v-else-if="event.priceMin != null">
          <span class="price tabular">{{ lira(event.priceMin) }}<small v-if="sellers.length > 1 || event.sessions > 1">'den</small></span>
          <span class="sellers">{{ sellerText }}</span>
        </template>
        <template v-else>
          <span class="price">{{ sellerText }}</span>
          <span class="sellers">fiyat sitede</span>
        </template>
      </div>

      <h3 class="title">{{ event.title }}</h3>
      <p class="where">{{ event.venue }}</p>
      <p class="meta">
        <span v-if="showDay" class="tabular">{{ weekdayShort(event.nextStart) }} {{ timeOf(event.nextStart) }}</span>
        <span v-if="event.ongoing" class="more">Her gün açık</span>
        <span v-else-if="moreDates > 0" class="more">+{{ moreDates }} tarih</span>
        <span v-if="event.saving && !event.soldOut" class="saving tabular">Satıcılar arası {{ lira(event.saving) }} fark</span>
      </p>
    </NuxtLink>
    <NuxtLink v-if="othersTo && event.others" :to="othersTo" :prefetch="false" class="others" :aria-label="`${event.actName ?? event.title}, ${event.others} etkinlik daha`">{{ event.others }} etkinlik daha</NuxtLink>

    <button class="heart" :aria-pressed="saved" :aria-label="saved ? 'Kaydedilenlerden çıkar' : 'Kaydet'" @click="favorites.toggle(event.id)">
      <Icon :name="saved ? 'ph:heart-fill' : 'ph:heart'" />
    </button>
  </article>
</template>

<style scoped>
.card { position: relative; min-width: 0; }
.link { display: block; }

.when, .city {
  position: absolute;
  left: 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 8px;
  font-size: 0.82rem;
  font-weight: 600;
  line-height: 1.2;
}
.when { top: 10px; background: rgb(23 19 43 / 0.82); backdrop-filter: blur(6px); color: var(--bilet); }
/* The city sits on the poster in the accent colour: the first thing to check is whether it is in your town. */
.city { bottom: 12px; max-width: calc(100% - 20px); background: var(--isik); color: var(--murekkep); font-weight: 700; }

.stub {
  position: relative;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin: -2px 10px 0;
  padding: 9px 12px 8px;
  background: var(--bilet);
  color: var(--murekkep);
  border-radius: 0 0 10px 10px;
  /* Perforation along the tear line, and a punched notch at each end. */
  --notch: radial-gradient(circle 6px at 0 0, transparent 98%, #000) left / 51% 100% no-repeat,
           radial-gradient(circle 6px at 100% 0, transparent 98%, #000) right / 51% 100% no-repeat;
  -webkit-mask: var(--notch);
  mask: var(--notch);
  transition: transform 0.3s var(--ease);
}
.stub::before {
  content: '';
  position: absolute;
  inset: 0 12px auto;
  border-top: 2px dotted rgb(27 22 51 / 0.35);
}
.price { font-family: var(--display); font-weight: 750; font-size: 1.06rem; font-stretch: 85%; letter-spacing: -0.01em; white-space: nowrap; }
.price small { font-family: var(--body); font-size: 0.74rem; font-weight: 500; opacity: 0.7; }
.sellers { font-size: 0.76rem; font-weight: 600; opacity: 0.72; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.title {
  margin-top: 12px;
  font-family: var(--display);
  font-stretch: 88%;
  font-weight: 700;
  font-size: 1.12rem;
  line-height: 1.15;
  letter-spacing: -0.01em;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-wrap: balance;
}
.where { margin-top: 4px; font-size: 0.88rem; color: var(--soluk); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta { display: flex; flex-wrap: wrap; gap: 4px 10px; margin-top: 2px; font-size: 0.82rem; color: var(--soluk); }
.more { color: var(--isik); font-weight: 600; }
.saving { color: #8be0a4; font-weight: 600; }

.others { display: inline-flex; align-items: center; min-height: 36px; color: var(--isik); font-size: 0.88rem; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }

.heart {
  position: absolute;
  top: 8px;
  right: 8px;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  font-size: 1.25rem;
  background: rgb(23 19 43 / 0.7);
  backdrop-filter: blur(6px);
  transition: transform 0.2s var(--ease), color 0.2s;
}
.heart:hover { transform: scale(1.08); }
.heart[aria-pressed='true'] { color: var(--tukendi); }

.sold :deep(.art) { filter: grayscale(0.85) brightness(0.75); }
.sold .stub { background: #cfc8b6; }
.sold .price { color: #a3392a; }

@media (hover: hover) {
  .link:hover :deep(.art) { transform: scale(1.035); }
  .link:hover .stub { transform: translateY(3px) rotate(-0.6deg); }
  .link:hover .title { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 3px; text-decoration-color: var(--isik); }
}

@media (max-width: 520px) {
  .stub { margin-inline: 6px; padding: 8px 9px 7px; }
  .price { font-size: 0.98rem; }
  .sellers { font-size: 0.7rem; }
  .title { font-size: 1rem; }
  .when, .city { left: 8px; font-size: 0.76rem; padding: 3px 7px; }
}
</style>

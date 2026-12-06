<script setup lang="ts">
// Vue-stuff
import { ref, watch, computed, type Ref } from 'vue';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import InputText from 'primevue/inputtext';
import ToggleSwitch from 'primevue/toggleswitch';
import Button from 'primevue/button';
import Select from 'primevue/select';
import { useToast } from 'primevue/usetoast';
import Splitter from 'primevue/splitter';
import SplitterPanel from 'primevue/splitterpanel';
import { FilterMatchMode, FilterOperator } from '@primevue/core/api';
import { useItemSave } from '@/generics/saveItem'
// globals and services
import "@/assets/main.css";
import { settings } from '@/globals/settings';
import { type Participant, updateParticipant, createParticipant, deleteParticipant, sendParticipantsMessage } from "@/services/participant_service";
import { type StyleName, makeStyle, avatarUri as buildAvatarUri } from '@/services/avatar_service';
import { participants } from '@/globals/participants';
import { sendModeratorMessage } from '@/services/moderator_service';
import { sendHomeMessage } from '@/services/home_service';

const { onSaveItem } = useItemSave();

const toast = useToast();

// type DraftParticipant = Participant & { isNew?: boolean };

const filters = ref({
  global: { value: null, matchMode: FilterMatchMode.CONTAINS },
});

/* ---------- rows ---------- */
const rows: Ref<Participant[]> = ref([...participants.value]);
/*watch(() => participants.value, v => {
  console.log("change in participants detected!")
  rows.value = [...v];
}, { deep: false });*/

watch(participants, v => { rows.value = [...v] }, { deep: true })

const editingRows = ref<Participant[]>([]);

/* ---------- avatar styles ---------- */
const avatarStyle = computed(() =>
  makeStyle((settings.value.avatar_style ?? 'glyphs') as StyleName)
);

function avatarUri(seed: string) {
  return buildAvatarUri(avatarStyle.value, seed);
}

/* ---------- seats ---------- */
const takenSeats = computed(
  () => new Set(rows.value.map(p => p.seat).filter((s): s is number => s != null))
);

function seatOptions(current: number | null) {
  const taken = new Set(takenSeats.value);
  if (current != null) taken.delete(current);
  return Array.from({ length: 99 }, (_, i) => i + 1).filter(s => !taken.has(s));
}

/* ---------- persistence ---------- */

// Persist a participant row to the backend, either creating or updating as necessary.
async function persist(participant: Participant) {
  if (!participant.id) {
    const saved = await onSaveItem("participant", createParticipant, participant)
    if (saved) {
      sendModeratorMessage({
        event_type: "add",
        command: "add_participant",
        participantid: saved
      })
      sendHomeMessage({
        event_type: "add",
        command: "add_participant",
        participantid: saved
      })
    }
  } else {
    sendModeratorMessage({
      event_type: "update",
      command: "update_participant",
      participantid: participant.id
    })
    sendHomeMessage({
      event_type: "update",
      command: "update_participant",
      participantid: participant.id
    })
    sendParticipantsMessage({
      event_type: "update",
      command: "update_participant",
      participantid: participant.id
    })
    updateParticipant(participant as Participant);
  }
}


function onRowEditSave(event: { data: Participant; newData: Participant; index: number }) {
  // not necessary?
  // rows.value[event.index] = event.newData;
  persist(event.newData);
}

function onRowEditCancel(event: { data: Participant; index: number }) {
  if (!event.data.id) rows.value.splice(event.index, 1);
}

function onRowEditDelete(event: { data: Participant; index: number }) {
  const participant = event.data;
  if (!participant.id) {
    rows.value.splice(event.index, 1);
    return;
  } else {
    deleteParticipant(participant.id)
    sendModeratorMessage({
      event_type: "delete",
      command: "delete_participant",
      participantid: participant.id
    })
    sendHomeMessage({
      event_type: "delete",
      command: "delete_participant",
      participantid: participant.id
    })
    toast.add({
      severity: 'success',
      summary: 'Participant deleted',
      detail: `Participant ${participant.name} has been deleted.`,
      life: 3000
    });
  }
}

function onAddParticipant() {
  const draft: Participant = {
    id: undefined,
    name: '',
    seat: seatOptions(null)[0] ?? null,
    interactions: false,
  };
  rows.value = [draft, ...rows.value];
  editingRows.value = [...editingRows.value, draft];
}

function onClearSeats() {
  participants.value.forEach(p => p.seat = null);
  //Promise.all(rows.value.map(persist)).then(fetchParticipants);
}

function onHandsOff() {
  participants.value.forEach(p => p.interactions = false);
  //Promise.all(rows.value.map(persist)).then(fetchParticipants);
}
</script>

<template>
  <div class="participant-manager">
    <div class="dashboard-header">

      <InputText style="width: 400px" v-model="filters.global.value" placeholder="Search participant ..."></InputText>

      <div class="participant-actions">
        <!--
        <Button @click="onHandsOff">
          <template #icon>
            <i class="material-symbols-outlined">do_not_touch</i>
          </template>
        </Button>
        -->

        <Button @click="onClearSeats">
          <template #icon>
            <i class="material-symbols-outlined">chair</i>
          </template>
        </Button>

        <Button label="Add" @click="onAddParticipant">
          <template #icon>
            <i class="material-symbols-outlined">add</i>
          </template>
        </Button>

      </div>
    </div>

    <Splitter class="dashboard">
      <SplitterPanel class="participants-container">

        <!-- :rowClass="(data: DraftParticipant) => (data.seat == null ? 'row-unseated' : '')" class="participants-table" -->
        <DataTable v-if="rows.length > 0" :value="rows" v-model:editingRows="editingRows" editMode="row" dataKey="id"
          scrollHeight="flex" tableLayout="fixed" @row-edit-save="onRowEditSave" @row-edit-cancel="onRowEditCancel"
          :rowClass="(data: Participant) => (data.seat == null ? 'row-unseated' : '')" class="participants-table"
          :filters="filters" filterDisplay="menu" :globalFilterFields="['name', 'seat']"
          :filterOperator="FilterOperator.OR" scrollable>

          <Column field="seat" header="Seat" style="width: 150px" sortable>
            <template #body="{ data }">
              <Select v-model="data.seat" :options="seatOptions(data.seat)" :show-clear="true" class="seat-select"
                @change="persist(data)">
                <template #value="{ value }">
                  <span v-if="value" class="seat">{{ value }}</span>
                  <span v-else>
                    <i style="color: var(--p-primary-500);" class="material-symbols-outlined">remove</i>
                  </span>
                </template>
              </Select>
            </template>
            <template #editor="{ data }">
              <Select v-model="data.seat" :options="seatOptions(data.seat)" :show-clear="true" placeholder="Assign"
                class="seat-select" />
            </template>
          </Column>

          <Column header="" style="width: 72px" bodyStyle="text-align: center">
            <template #body="{ data }">
              <img :src="avatarUri(data.name)" width="44" height="44"
                :class="['avatar', data.seat == null ? 'avatar-unseated' : 'avatar-seated']" />
            </template>
          </Column>

          <Column field="name" header="Name" sortable>
            <template #body="{ data }">
              <span class="participant-name">{{ data.name }}</span>
            </template>
            <template #editor="{ data, field }">
              <InputText v-model="data[field]" fluid autofocus />
            </template>
          </Column>

          <!--
          <Column header="Interactions" style="width: 120px" bodyStyle="text-align: center"
            headerStyle="text-align: center">
            <template #body="{ data }">
              <ToggleSwitch v-model="data.interactions" @change="persist(data)" />
            </template>
          </Column> -->

          <Column :rowEditor="true" style="width: 110px;" bodyStyle="text-align: center">
            <template #body="{ data, index, editorInitCallback }">
              <div class="interactions">
                <Button text rounded @click="editorInitCallback($event)">
                  <template #icon><i class="material-symbols-outlined">edit</i></template>
                </Button>
                <Button text rounded @click="onRowEditDelete({ data, index })">
                  <template #icon><i class="material-symbols-outlined">delete</i></template>
                </Button>
              </div>
            </template>
            <template #editor="{ editorSaveCallback, editorCancelCallback }">
              <div class="interactions">
                <Button text rounded @click="editorSaveCallback($event)">
                  <template #icon><i class="material-symbols-outlined">check</i></template>
                </Button>
                <Button text rounded @click="editorCancelCallback($event)">
                  <template #icon><i class="material-symbols-outlined">close</i></template>
                </Button>
              </div>
            </template>
          </Column>
        </DataTable>
      </SplitterPanel>
    </Splitter>
  </div>
</template>

<style scoped>
.participant-manager {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.dashboard {
  flex: 1;
  min-height: 0;
}

.participants-container {
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  aspect-ratio: var(--grid-aspect);
  width: 100%;
  height: 100%;
  max-height: 100%;
  min-height: 0;
  margin: auto;
  gap: var(--space-medium);
  padding: var(--space-medium);
  border-radius: var(--br-medium);
}

.participant-actions {
  display: flex;
  align-items: center;
  gap: var(--space-small);
  margin-left: auto;
}

.participants-table {
  min-height: 0;
}

.avatar {
  border-radius: 50%;
  background: var(--p-surface-100);
  box-shadow: 0 0 0 2px var(--p-surface-200);
  display: block;
}

.avatar-unseated {
  opacity: 0.5;
}

.seat-select {
  width: 100%;
  text-align: center;
  outline: none;
  border: none;
  box-shadow: none;
  background: transparent;
}

.seat {
  font-weight: bold;
  color: var(--p-primary-500);
  font-size: var(--fs-large);
  font-family: "Firacode", monospace;
}

.participant-name {
  color: var(--p-primary-500);
  font-weight: bold;
}

.interactions {
  display: flex;
  justify-content: center;
  gap: var(--space-small);
}

:deep(.p-datatable-thead > tr > th) {
  background: var(--p-primary-500);
  color: white;
  font-size: var(--fs-medium);
  font-weight: bold;
}

:deep(.p-datatable-tbody > tr:hover) {
  background: var(--p-surface-100);
}

:deep(.p-datatable-thead > tr > th:hover) {
  background: var(--p-primary-500);
  color: white;
}

:deep(.p-datatable-sort-icon) {
  filter: brightness(0) invert(1);
}

:deep(.row-unseated) {
  border-left: 4px solid var(--p-primary-500);
}

:deep(.row-unseated .participant-name) {
  opacity: 0.5;
}
</style>
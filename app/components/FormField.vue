<script setup lang="ts">
/* Label above, control, error below. The control is a slot so the field
   stays one component for input, select and textarea alike. */
withDefaults(defineProps<{
  id: string
  label: string
  error?: string
  hint?: string
  required?: boolean
}>(), {})
</script>

<template>
  <div class="field" :class="{ 'field--bad': error }">
    <label :for="id">{{ label }}<span v-if="required" class="field__req" aria-hidden="true"> *</span></label>
    <slot :aria="{ 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': error ? `${id}-err` : hint ? `${id}-hint` : undefined }" />
    <p v-if="hint && !error" :id="`${id}-hint`" class="field__hint">{{ hint }}</p>
    <p v-if="error" :id="`${id}-err`" class="err field__err">{{ error }}</p>
  </div>
</template>

<style scoped>
/* align-content: start, so a field beside one showing an error keeps its label
   and control together instead of stretching to the taller row */
.field { display: grid; gap: 6px; align-content: start; }
label { font-family: var(--tm-sys-type-data-family); font-size: 10.5px; letter-spacing: var(--tm-sys-type-label-track); text-transform: uppercase; color: var(--tm-sys-color-on-surface-faint); }
.field__req { color: var(--tm-sys-color-secondary-hover); }
.field :deep(input), .field :deep(select), .field :deep(textarea) {
  width: 100%; background: var(--tm-sys-color-surface); border: 1px solid var(--tm-sys-color-outline);
  border-radius: var(--tm-sys-shape-corner); padding: 12px 13px; min-height: var(--tm-sys-density-control-h);
  color: var(--tm-sys-color-on-surface); font-family: var(--tm-sys-type-body-family); font-size: 16px;
  transition: border-color var(--tm-sys-motion-duration-short-2) var(--tm-sys-motion-easing-standard);
}
.field :deep(input::placeholder), .field :deep(textarea::placeholder) { color: var(--tm-sys-color-on-surface-faint); opacity: 1; }
.field :deep(textarea) { min-height: 120px; resize: vertical; line-height: 1.55; }
.field :deep(input:focus), .field :deep(select:focus), .field :deep(textarea:focus) { border-color: var(--tm-sys-color-primary); outline: none; }
.field :deep(select) {
  font-family: var(--tm-sys-type-data-family); font-size: 13px; appearance: none; -webkit-appearance: none;
  background-image: linear-gradient(45deg, transparent 50%, var(--tm-sys-color-on-surface-faint) 50%), linear-gradient(135deg, var(--tm-sys-color-on-surface-faint) 50%, transparent 50%);
  background-position: calc(100% - 18px) 50%, calc(100% - 13px) 50%;
  background-size: 5px 5px, 5px 5px; background-repeat: no-repeat; padding-right: 38px;
}
/* the open list. Where it can be styled (Chrome/Edge 135+, Android Chrome) it is a
   raised surface with a hairline and the green highlight; elsewhere the native list
   stays, coloured where the browser allows it (Firefox, Chrome on Windows). */
.field :deep(select option) { background-color: var(--tm-sys-color-surface-raised-2); color: var(--tm-sys-color-on-surface); }
@supports (appearance: base-select) {
  .field :deep(select), .field :deep(select::picker(select)) { appearance: base-select; }
  .field :deep(select) { text-align: left; cursor: pointer; }
  .field :deep(select::picker-icon) { display: none; }
  .field :deep(select:open) { border-color: var(--tm-sys-color-primary); }
  .field :deep(select::picker(select)) {
    margin-top: 4px; padding: 4px; max-height: min(320px, 50vh); overflow-y: auto;
    background: var(--tm-sys-elevation-3-bg); border: 1px solid var(--tm-sys-elevation-3-line);
    border-radius: var(--tm-sys-shape-corner); color: var(--tm-sys-color-on-surface);
    opacity: 0; transform: translateY(-4px);
    transition: opacity var(--tm-sys-motion-duration-short-2) var(--tm-sys-motion-easing-standard),
      transform var(--tm-sys-motion-duration-short-2) var(--tm-sys-motion-easing-standard),
      overlay var(--tm-sys-motion-duration-short-2) allow-discrete, display var(--tm-sys-motion-duration-short-2) allow-discrete;
  }
  .field :deep(select:open::picker(select)) { opacity: 1; transform: none; }
  @starting-style { .field :deep(select:open::picker(select)) { opacity: 0; transform: translateY(-4px); } }
  .field :deep(select option) {
    display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: var(--tm-sys-shape-corner);
    background: transparent; font-family: var(--tm-sys-type-data-family); font-size: 13px; cursor: pointer;
  }
  .field :deep(select option:hover), .field :deep(select option:focus-visible) {
    background: color-mix(in srgb, var(--tm-sys-color-on-surface) var(--tm-sys-state-hover), transparent); outline: none;
  }
  .field :deep(select option:checked) { color: var(--tm-sys-color-primary-hover); background: var(--tm-sys-color-primary-tint); }
  .field :deep(select option::checkmark) { order: 1; margin-left: auto; color: var(--tm-sys-color-primary-hover); }
  .field :deep(select option:disabled) { color: var(--tm-sys-color-on-surface-faint); cursor: default; background: transparent; }
}
.field--bad :deep(input), .field--bad :deep(select), .field--bad :deep(textarea) { border-color: var(--tm-sys-color-error); }
.field__hint { font-family: var(--tm-sys-type-data-family); font-size: var(--tm-sys-type-data-size-sm); color: var(--tm-sys-color-on-surface-faint); margin: 0; line-height: 1.6; }
.field__err { margin-top: 0; }
</style>

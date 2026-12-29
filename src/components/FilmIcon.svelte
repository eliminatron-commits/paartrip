<script lang="ts">
  // Zeichen für einen Film: ein Streifen mit Lochrand und einem Dreieck darin. Übernimmt die Schriftfarbe.
</script>

<svg viewBox="0 0 28 22" aria-hidden="true">
  <rect x="1.200" y="1.200" width="25.600" height="19.600" rx="3.400" />
  <path d="M6.500 1.200v19.600M21.500 1.200v19.600M1.200 7.700h5.300M1.200 14.300h5.300M21.500 7.700h5.300M21.500 14.300h5.300" />
  <path class="play" d="M11.600 7.200v7.600l6-3.800z" />
</svg>

<style>
  svg {
    flex: none;
    width: 28px;
    height: 22px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.800;
    stroke-linejoin: round;
  }

  .play {
    fill: currentColor;
  }
</style>

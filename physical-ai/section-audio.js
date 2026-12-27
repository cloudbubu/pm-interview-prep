(() => {
  'use strict';

  function addBar(element, id, after = null) {
    if (!element || !audioRecord(id) || element.querySelector(`[data-audio-bar="${id}"]`)) return;
    if (after) after.insertAdjacentHTML('afterend', audioBar(id));
    else element.insertAdjacentHTML('afterbegin', audioBar(id));
  }

  function itemBar(element, id) {
    if (!element) return;
    const answer = element.querySelector('.answer');
    if (answer) addBar(answer, id);
    else addBar(element, id, element.querySelector(':scope > h2, :scope > h3, :scope > .videoheading, :scope > .transcript-meta'));
  }

  function installSectionAudio() {
    if (query) return;
    const content = document.getElementById('content');
    if (!content) return;

    if (topic === 'methods') {
      DATA.methods.forEach(item => itemBar(document.getElementById(item.id), item.id));
    } else if (topic === 'concepts' || topic === 'components') {
      DATA[topic].forEach((item, index) => itemBar(document.getElementById(topic + index), topic + index));
    } else if (topic === 'excerpts') {
      const summary = content.querySelector('.summary-points');
      addBar(summary, 'excerpts-summary');
      DATA.excerpts.forEach(item => itemBar(document.getElementById(item.id), item.id));
    } else if (topic === 'transcript') {
      const notice = content.querySelector('.source-note');
      if (notice && !content.querySelector('.transcript-reading-note')) {
        const note = document.createElement('p');
        note.className = 'note transcript-reading-note';
        note.textContent = L('播放按钮朗读整理后的原语言文本；回听原始录音仍需选择本机视频。', 'Play reads the edited text in its original language. Select the local video to review the original recording.');
        notice.after(note);
      }
      DATA.transcript.forEach(item => itemBar(document.getElementById(item.id), item.id));
    } else if (topic === 'video') {
      DATA.video.forEach((item, index) => itemBar(document.getElementById('v' + item.time), 'video' + index));
    } else if (topic === 'insights') {
      content.querySelectorAll(':scope > article.item').forEach((element, index) => {
        element.id = 'insights' + index;
        itemBar(element, element.id);
      });
    } else if (topic === 'case') {
      const introduction = content.querySelector(':scope > .intro');
      addBar(content, 'case-intro', introduction || content.querySelector(':scope > h1'));
      const architecture = content.querySelector('.arch-note');
      addBar(architecture, 'case-arch-' + archSelected, architecture?.querySelector('b'));
      const simulator = content.querySelector('#simulator');
      addBar(simulator, 'case-sim-' + sim.scenario, simulator?.querySelector('.note'));
      content.querySelectorAll(':scope > div.item').forEach((element, index) => itemBar(element, 'case-gate-' + index));
    }
    updateAudioBars();
  }

  const originalRender = render;
  render = function () {
    originalRender();
    installSectionAudio();
  };

  document.addEventListener('click', event => {
    if (event.target.closest('button[data-arch], button[data-route]')) stopNarration();
  }, true);
  document.addEventListener('change', event => {
    if (event.target.id === 'scenario') stopNarration();
  }, true);

  installSectionAudio();
})();

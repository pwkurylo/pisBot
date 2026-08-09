// Текст після /podryunkaty для кожного см (−5 … +10).
// Плейсхолдери: {nickname}  {delta}  {total}  {last_unlucky}
// {delta} вже зі знаком: +7, -3, 0
// {total} — загальна довжина з "см"
// {last_unlucky} — нік останнього, кому випав мінус.
// Блок {unlucky}...{/unlucky} показується лише якщо такий гравець є
// (і це не ти сам). Зручно для +1…+5.

export const PLAY_MESSAGES = {
  '-5':
    '🔥 {nickname} Акуратніше шановний, ти ж його нахєр відірвеш!!!\nСьогодні: {delta} см ну ось, пездець, будеш дьоргати його акуратніше наступного разу, їбанько 🥶\nДовжина піськи: {total}',
  '-4':
    '🔥 {nickname} Боже правий, навчися як дрочити спершу а потім берися за діло\nСьогодні: {delta} см — ну маємо що маємо🥶\nДовжина піськи: {total}',
  '-3':
    '🔥 {nickname} подрюнькав малого!\nСьогодні: {delta} см — ну могло бути гірше \nДовжина піськи: {total}',
  '-2':
    '🔥 {nickname} подрюнькав малого!\nСьогодні: {delta} см — та він і так тобі не сильно потрібен у\nДовжина піськи: {total}',
  '-1':
    '🔥 {nickname} Ну синку буває!\nСьогодні: {delta} см — не така і велика втрата у\nДовжина піськи: {total}',
  0: '🔥 {nickname} шо дрочив шо не дрочив!\nСьогодні: Великий і здоровий 0!!! старайся краще\nДовжина піськи: {total}',
  1: '🔥 {nickname} трішки пожмякав маленького!\nСьогодні: {delta} см — це вже щось, хоч і мало...\nДовжина піськи: {total}{unlucky}\nА {last_unlucky} ось цьому лахапедіні взагалі відірвало кусок хуя{/unlucky}',
  2: '🔥 {nickname} подьоргав трішки краще!\nСьогодні: Сьогодні ти витягнув малого на 2 сантиметри, вже щось\nДовжина піськи: {total}{unlucky}\nА {last_unlucky} ось цьому лахапедіні взагалі відірвало кусок хуя{/unlucky}',
  3: '🔥 {nickname} подрюнькав дружка!\nСьогодні: 3 сантиметри це вже щось!!!\nДовжина піськи: {total}{unlucky}\nА {last_unlucky} ось цьому лахапедіні взагалі відірвало кусок хуя{/unlucky}',
  4: '🔥 {nickname} може бути, але старайся краще дрочити!🤩\nСьогодні: {delta} см — сьогодні твій день, мож тішитися\nДовжина піськи: {total}{unlucky}\nА {last_unlucky} ось цьому лахапедіні взагалі відірвало кусок хуя{/unlucky}',
  5: '🔥 {nickname} памятай, головне стабльність!!!\nСьогодні: {delta} см — сьогодні твій день, мож тішитися\nДовжина піськи: {total}{unlucky}\nА {last_unlucky} ось цьому лахапедіні взагалі відірвало кусок хуя{/unlucky}',
  6: '🔥 {nickname} мож рахувати себе везунчиком засранець!\nСьогодні: {delta} см — сьогодні твій день, мож тішитися\nДовжина піськи: {total}',
  7: '🔥 {nickname} вмієш дрочити доволі непогано!\nСьогодні: {delta} см — їбать ти красавчик!!\nДовжина піськи: {total}',
  8: '🔥 {nickname} Йосип на кобилі!!!\nСьогодні: 8 сантиметрів це гарно!! передавай вітання мамі!!\nДовжина піськи: {total}',
  9: '🔥 {nickname} Їбала жаба гадюку!!!\nСьогодні: 9 сантиметрів, одразу видно спеціаліста дрочки!!\nДовжина піськи: {total}',
  10: '🔥 {nickname} Їбалися гуси!!!\nСьогодні: {delta} см — їбать ти красавчик!!\nДовжина піськи: {total}',
};

export function fillPlayMessage(delta, { nickname, total, lastUnlucky }) {
  const signedDelta = delta > 0 ? `+${delta}` : String(delta);
  let template = PLAY_MESSAGES[delta] ?? PLAY_MESSAGES[String(delta)];

  if (!template) {
    return `🔥 ${nickname} подрюнькав малого!\nСьогодні: ${signedDelta} см\nДовжина піськи: ${total}`;
  }

  if (lastUnlucky) {
    template = template
      .replaceAll('{unlucky}', '')
      .replaceAll('{/unlucky}', '')
      .replaceAll('{last_unlucky}', lastUnlucky);
  } else {
    template = template.replace(/\{unlucky\}[\s\S]*?\{\/unlucky\}/g, '');
  }

  return template
    .replaceAll('{nickname}', nickname)
    .replaceAll('{delta}', signedDelta)
    .replaceAll('{total}', total);
}

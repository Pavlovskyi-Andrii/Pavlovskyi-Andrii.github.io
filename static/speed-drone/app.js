import * as THREE from 'three';
import { OrbitControls } from './OrbitControls.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n, d = 0) => Number(n).toLocaleString('uk-UA', { minimumFractionDigits: d, maximumFractionDigits: d });

/* ---------- theme ---------- */
$('#theme').addEventListener('click', () => {
  const r = document.documentElement;
  r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light';
  try { localStorage.setItem('theme', r.dataset.theme); } catch (e) { /* storage may be blocked */ }
});

/* ---------- shared tooltip ---------- */
const tip = $('#tip');
function showTip(html, x, y) { tip.innerHTML = html; tip.style.opacity = 1; const w = tip.offsetWidth; tip.style.left = Math.min(x + 14, innerWidth - w - 8) + 'px'; tip.style.top = (y + 14) + 'px'; }
function hideTip() { tip.style.opacity = 0; }

/* ---------- static data ---------- */
const GROUPS = { nose: 'Ніс', sled: 'Салазки електроніки', bat: 'Акумулятори', mid: 'Середня секція', cage: 'Касета ESC', tail: 'Хвіст', prop: 'Силова установка', pad: 'Стартовий стіл' };
const PRINT = {
  '01': ['PA6-CF', 'Стоячи, хвостом на столі. Стіл ≥ 240 × 240 мм, 4 периметри, 40 % гіроїд'],
  '02': ['PA6-CF', 'Стоячи, муфтою вниз. 4 периметри, 40 % гіроїд'],
  '03': ['PETG прозорий', 'Стоячи, основою вниз. 4 периметри, без заповнення. Без CF!'],
  '04': ['PA6-CF', 'Стоячи, кільцем вниз'],
  '05': ['PA6-CF', 'Пласко'],
  '06': ['PA, ASA або PETG', 'Стоячи, основою вниз'],
  '07': ['PA або ASA', 'Стоячи, диском вниз. Поруч гріються шунти FCHUB'],
  '08': ['PETG', 'Пласко. Не летить, лишається на землі'],
};

const COMPONENTS = [
  { n: 'Мотори × 4', id: 'ref_motor_bells', o: 'T-Motor Velox V3115 900KV', v: 'T-Motor Velox V3115 900KV', b: 'same',
    w: 'Один з небагатьох 31xx-моторів з паспортом до 12S. 900KV на ~43 В дає ~35 тис. об/хв під навантаженням, а саме стільки потрібно 6″ гвинту з великим кроком. 113 г, пік 83 А протягом 10 с.',
    a: 'V3115 640KV з 7″ гвинтом: менший струм і повільніший кінець лопаті, але потрібні більші гондоли і довші пілони.' },
  { n: 'ESC × 4', id: 'ref_escs', o: 'Власні 90 × 26 мм: DRV8353RS і 6 × IPT015N10N5 (100 В, 1,5 мОм)', v: 'APD 120F3[X] V2', b: 'ch',
    w: 'Серійний одиночний ESC на 12S: 120 А тривало і 200 А пік, з запасом на 83 А піку мотора. Окремі плати стають квадратом і утворюють тунель охолодження. Прошивка BLHeli_32, а цей проєкт закрито у 2024 році, тож оновлень не буде.',
    a: 'Повернутися до своїх плат на DRV8353 (тонші й дешевші, але треба розробити). Або інші 12S-ESC на 80–120 А шириною до 30 мм.' },
  { n: 'Польотний контролер', id: 'ref_fc', o: 'Власна 36 × 48 мм: STM32H743, ICM-42688-P + IIM-42652, флеш W25N01G, CAN', v: 'Matek H743 (V4) або інший H743 з CAN', b: 'ch',
    w: 'ArduPilot має готовий режим tail-sitter, працює з датчиком повітряної швидкості, DroneCAN і чорною скринькою. H743-SLIM V3 знято з виробництва в червні 2025, тому беріть V4. Кріплення 30,5 мм.',
    a: 'Контролер класу Pixhawk (наприклад CubeOrange+) з трьома IMU з підігрівом: надійніше, але важче і більше.' },
  { n: 'Плата живлення', id: 'ref_fchub', o: 'Власна 40 × 72 мм: 8 шунтів 0,2 мОм, INA228 + INA240, BEC LMR38020', v: 'Matek FCHUB-12S V2', b: 'ch',
    w: 'Вхід 8–60 В, датчик струму на 440 А покриває 330 А з запасом, BEC 5 В і 12 В. Стає на ті самі отвори 30,5, що й FC, з другого боку салазок.',
    a: 'Окремий датчик Mauch PL-200 з BEC: точніше міряє струм, але додає дроти і масу.' },
  { n: 'GNSS і компас', id: 'ref_gnss', o: 'Носова плата: NEO-M9N + STM32G474 (DroneCAN)', v: 'Matek M9N-G4-3100', b: 'same',
    w: 'Майже копія оригінальної носової плати: NEO-M9N на 25 Гц, компас RM3100 і STM32G474 як вузол DroneCAN. 36 × 36 × 12 мм, 16 г. Стоїть під прозорим PETG, у горизонтальному польоті антена дивиться вгору.',
    a: 'Будь-який DroneCAN-модуль на u-blox M10. Без DroneCAN підійде UART-модуль, але дроти до носа стануть товщими.' },
  { n: 'Датчик швидкості', id: 'ref_airspeed', o: 'Honeywell SSCDRRN005PD2A3 (±5 psi)', v: 'Honeywell SSC ±5 psi або MS4525DO 5 psi', b: 'same',
    w: 'На 580 км/год динамічний тиск ≈ 2,3 psi. Поширені модулі на 1 psi (Matek ASPD-4525) впираються в ~100 м/с. Діапазон 5 psi вистачає до ~240 м/с.',
    a: 'Будь-який диференційний I²C-датчик на 5 psi. Сенсори на 1 psi і DLVR-L10D для цієї швидкості не годяться.' },
  { n: 'Трубка Прандтля', id: 'ref_pitot', o: 'Трубка в кінчику носа', v: 'Трубка Ø4 на пілончику під носом', b: 'ch',
    w: 'У v3 кінчик носа зайняла камера, тому трубку винесено на пілончик з нахилом 45°. Вона виступає на 35 мм уперед, за межі примежового шару і зони впливу носа.',
    a: 'Готова трубка Прандтля Ø4–5 мм з алюмінію або латуні.' },
  { n: 'Камера', id: 'ref_camera', o: 'Не видно в ролику', v: 'DJI O4 Air Unit Pro, камера в носі за вікном', b: 'new',
    w: 'Запис 4K/120 на борту з сенсора 1/1,3″ — доказ швидкості і матеріал для розбору флатеру і вібрацій. Модуль камери 25,6 × 20 × 23,3 мм, 16,4 г з коаксом, кабель 130 мм дістає до Air Unit на салазках.',
    a: 'Walksnail Avatar HD Pro. HDZero, якщо важливіша мінімальна затримка, а не запис 4K. Аналогова камера, якщо треба найлегше.' },
  { n: 'Приймач', id: 'ref_elrs_rx', o: '—', v: 'ExpressLRS 2,4 ГГц', b: 'new',
    w: 'Затримка в кілька мілісекунд і телеметрія. Антена виведена в прозорий ніс, подалі від вуглеволокна.',
    a: 'ELRS 900 МГц, якщо потрібна більша дальність. Crossfire теж підійде.' },
  { n: 'Акумулятори', id: 'ref_lipo_a', o: '2 × 6S послідовно', v: '2 × 6S ~2200 мА·год, ≥ 150C, до 35 × 42 × 106 мм', b: 'ch',
    w: 'У v1 відсік був замалий для пакетів, які дадуть 300+ А. У v3 він під 2200 мА·год, а апарат подовжено на 28 мм. Пакети з\'єднані послідовно, тому весь струм іде через кожен з них.',
    a: 'Один 12S-пакет зменшив би кількість роз\'ємів, але не влізе в трубу Ø100. Li-ion 21700 не віддасть 300 А.' },
  { n: 'Конденсатори', id: 'ref_cap_board', o: '12 × 150 мкФ / 100 В і 2 × TVS 5.0SMDJ58A', v: 'Та сама схема: 4 low-ESR 63–100 В і TVS 58 В', b: 'same',
    w: 'Стрибки струму в сотні ампер на довгих дротах дають сплески напруги. Конденсатори біля ESC їх гасять, а TVS на 58 В зрізає те, що лишилось (12S — це до 50,4 В).',
    a: 'Полімерні конденсатори на 63 В: менший ESR, але менший запас по напрузі.' },
  { n: 'Силова проводка', id: 'ref_power_leads', o: '—', v: '8 AWG, роз\'єм AS150U або QS8', b: 'new',
    w: 'XT90 тримає ~90 А тривало, а тут 330 А. AS150U і QS8 розраховані на такі струми і мають антиіскрову версію.',
    a: 'Пайка напряму без роз\'єму: найменший опір, але кожна заміна АКБ — це паяльник.' },
  { n: 'Корпус', id: '01_tail_section_PA6-CF', o: 'PA6-CF', v: 'PA6-CF, ніс — прозорий PETG', b: 'same',
    w: 'Нейлон з вуглеволокном жорсткий, тримає ~120 °C і не розколюється при ударі, як PLA. Ніс без вуглеволокна, бо CF екранує радіо і GNSS.',
    a: 'PET-CF: простіше друкувати і менше тягне вологу, але трохи крихкіший. Середню секцію можна замінити готовою карбоновою трубою Ø100.' },
  { n: 'Пропелери', id: 'ref_props', o: 'Не видно в ролику', v: 'Відкрите питання: 6″, 3 лопаті, крок ~11–12″', b: 'new',
    w: 'Гвинт має витримати ~35 тис. об/хв, а кінець лопаті йде на ~0,94 Маха. Звичайні 6″ гвинти мають малий крок, а електро-гвинти APC за їхнім же правилом (145 000 / діаметр) обмежені ~24 тис. об/хв на 6″.',
    a: 'Фрезеровані або друковані гвинти з високим кроком, балансовані, з перевіркою на розрив на стенді.' },
];

const RISKS = [
  ['hi', 'Пропелери не вибрано', 'Без серійних 6″ гвинтів з кроком 11–12″ і рейтингом ≥ 40 тис. об/хв апарат не вийде на розрахункову швидкість. Це головний відкритий пункт.'],
  ['hi', 'Флатер пілонів на 160 м/с', 'Статично пілони міцні з величезним запасом: напруження в корені під тягою ≈ 0,4 МПа. Аеропружність не перевірено. Лонжерони Ø3 додають жорсткості, але потрібен тест на прогресивних швидкостях із записом камери.'],
  ['md', 'BLHeli_32 закрито', 'APD 120F3 працює на BLHeli_32, оновлень не буде. Для довгого проєкту краще ESC з AM32 або відкритою прошивкою.'],
  ['md', 'Кріплення мотора', 'Схему отворів V3115 не вдалося підтвердити. Пази покривають і коло Ø19, і квадрат 19 × 19. Звірте з мотором до друку.'],
  ['md', 'Маса пластику ~860 г', 'Це третина злітної маси. Резерв — менше заповнення пілонів (вони майже не навантажені) або карбонова труба замість середньої секції.'],
  ['lo', 'Габарит O4 Air Unit', 'Модуль на салазках показано умовним блоком 9 × 30 × 30 мм. Звірте з реальним виробом. Кишеня камери в носі зроблена за паспортом: 25,6 × 20 × 23,3 мм.'],
  ['lo', 'GNSS на старті', 'Під час вертикального старту антена дивиться вбік, а не в небо. Фікс GNSS варто отримати до зльоту, а в горизонтальному польоті антена дивиться вгору.'],
  ['lo', 'Вікно камери', 'Диск з PC 1 мм під тиском 15,9 кПа навантажений слабко. Але клей і посадку варто перевірити на вібростенді.'],
];

const MASS = [
  ['Друковані деталі', 'з CAD, без стартового столу', null, false],
  ['АКБ 2 × 6S 2200', 'high-C', 680, true],
  ['Мотори 4 × V3115', 'паспорт: 113 г', 452, false],
  ['Дроти і роз\'єми', '8 і 14 AWG, AS150U', 150, true],
  ['ESC 4 × APD 120F3', '', 120, true],
  ['Авіоніка', 'FC, FCHUB, GNSS, O4 Pro, RX, датчик', 95, true],
  ['Пропелери 4 × 6″', '', 40, true],
  ['Конденсатори і плата', '', 40, true],
  ['Кріплення, лонжерони, вікно', '', 40, true],
];

const STEPS = [
  { t: 'Зібраний апарат', s: 'На стартовому столі', pad: true, upright: true, dir: [0.55, 0.32, 1], fit: 1.14,
    d: 'Так апарат стоїть перед стартом: вертикально, гондолами в чашках стартового столу. Ніс угорі, гвинти тягнуть уздовж осі.',
    l: ['Довжина 548 мм, фюзеляж Ø100 мм', '4 пілони у X-схемі, мотори на радіусі 135 мм', 'Три секції на байонетах: хвіст, середня, ніс'],
    tags: ['03_nose_cone_PETG-clear', '02_mid_section_PA6-CF', '01_tail_section_PA6-CF', 'ref_props', '08_launch_pad_PETG'] },
  { t: 'Ніс: камера і ПВД', s: 'Прозорий PETG', off: { nose: 170 }, focus: ['nose'],
    d: 'Ніс знімається поворотом на 30°. Він прозорий: крізь нього «бачать» GNSS і антена приймача, а камера дивиться крізь плоске вікно в кінчику.',
    l: ['Камера DJI O4 Pro: 25,6 × 20 × 23,3 мм, 2 гвинти M2 крізь стінку', 'Вікно з полікарбонату Ø33,6 × 1 мм', 'Трубка Прандтля Ø4 на пілончику, виступає на 35 мм', 'Канал для силіконових трубок усередину носа'],
    tags: ['ref_camera', 'ref_window', 'ref_pitot', '03_nose_cone_PETG-clear'] },
  { t: 'Салазки електроніки', s: 'FC, живлення, відео, GNSS', off: { nose: 340, sled: 190 }, focus: ['sled'],
    d: 'Уся авіоніка стоїть на одних салазках і виймається разом. FC і плата живлення закріплені з двох боків на спільних отворах 30,5, на «язику» — Air Unit і GNSS.',
    l: ['Matek H743 + FCHUB-12S V2 спина до спини', 'DJI O4 Air Unit Pro', 'GNSS M9N-G4-3100 з компасом, DroneCAN', 'Приймач ELRS і датчик тиску ±5 psi'],
    tags: ['ref_fc', 'ref_fchub', 'ref_vtx', 'ref_gnss', 'ref_elrs_rx', 'ref_airspeed'] },
  { t: 'Акумулятори', s: '2 × 6S = 12S', off: { nose: 560, sled: 400, bat: 230 }, focus: ['bat'],
    d: 'Два 6S-пакети лежать пліч-о-пліч у ложементі і з\'єднані послідовно. Це найважча частина апарата, тому вона ближче до носа: центр мас має бути попереду пілонів.',
    l: ['2 × 6S ~2200 мА·год, до 35 × 42 × 106 мм', 'Ложемент з перегородкою і прорізами під липучку', 'Силовий кабель 8 AWG іде вниз до плати конденсаторів'],
    tags: ['ref_lipo_a', 'ref_lipo_b', 'ref_power_leads', '06_battery_cradle_PETG'] },
  { t: 'Середня секція', s: 'Байонети з двох боків', off: { nose: 660, sled: 500, bat: 330, mid: 160 }, focus: ['mid'],
    d: 'Середня секція — просто труба з двома байонетами. Знизу муфта надівається на хвіст, зверху хвостовик приймає ніс. Полиця всередині тримає ложемент АКБ.',
    l: ['3 виступи по 120°, поворот на 30°', 'Стопорний гвинт M2 на кожному стику', 'Перехід з фаскою 45°: друкується без підтримок'],
    tags: ['02_mid_section_PA6-CF'] },
  { t: 'Касета ESC', s: 'Тунель охолодження', off: { nose: 660, sled: 500, bat: 330, mid: 160, cage: -240 }, focus: ['cage'],
    d: 'Касета виходить з хвоста донизу, тож ESC можна обслуговувати, не розбираючи апарат. Чотири ESC стоять квадратом і утворюють тунель, крізь який іде повітря від NACA-забірників.',
    l: ['4 × APD 120F3[X] V2 у пазах стійок', 'Плата конденсаторів на рамці зверху', 'Кріплення: 4 гвинти M3 крізь стінку хвоста'],
    tags: ['ref_escs', 'ref_cap_board', '04_esc_cage_PA6-CF', '05_cap_frame_PA6-CF'] },
  { t: 'Силова установка', s: 'Мотори, гвинти, пілони', off: {}, idoff: { ref_props: 90 }, focus: ['prop'], focusIds: ['ref_phase_wires', 'ref_spars'], dir: [-0.75, 0.5, 1], fit: 1.22,
    d: 'Кожен мотор стоїть у гондолі на кінці пілона. Фазні дроти йдуть каналом усередині пілона, а карбоновий пруток Ø3 пронизує пілон і гондолу.',
    l: ['T-Motor Velox V3115 900KV, 113 г', 'Гвинти 6″, 2 CW + 2 CCW, зазор до фюзеляжу 9 мм', 'Фази 3 × 14 AWG у каналі пілона', 'Лонжерон Ø3 × ~110 мм'],
    tags: ['ref_motor_bells', 'ref_props', 'ref_phase_wires', 'ref_spars', '01_tail_section_PA6-CF'] },
  { t: 'Розріз', s: 'Усе на своїх місцях', off: {}, cut: true, rows: true, dir: [0.05, 0.22, 1], fit: 1.04, fitSkip: ['prop', 'pad'],
    d: 'Ближню половину знято. Видно повну компоновку від хвоста до носа: касета ESC, конденсатори, АКБ, салазки з авіонікою і камера в носі.',
    l: ['Хвіст: ESC і конденсатори', 'Середина: 2 × 6S', 'Над АКБ: FC, живлення, відео, GNSS', 'Ніс: камера, вікно, трубка Прандтля'],
    tags: ['ref_escs', 'ref_cap_board', 'ref_lipo_a', 'ref_fchub', 'ref_vtx', 'ref_camera'] },
];

/* ---------- tables ---------- */
const BADGE = { same: ['same', 'як в оригіналі'], ch: ['ch', 'замінено'], new: ['new', 'додано'] };
$('#ctab').innerHTML = COMPONENTS.map((c) => `<tr>
  <td><b>${esc(c.n)}</b><br><button class="show" type="button" data-show="${esc(c.id)}">Показати в 3D</button></td>
  <td>${esc(c.o)}</td>
  <td><b>${esc(c.v)}</b><span class="badge ${BADGE[c.b][0]}">${BADGE[c.b][1]}</span></td>
  <td>${esc(c.w)}<div class="alt"><b>Замість:</b> ${esc(c.a)}</div></td></tr>`).join('');
$('#risks').innerHTML = RISKS.map(([lv, t, p]) => `<div class="risk glass"><span class="lv ${lv}">${{ hi: 'високий', md: 'середній', lo: 'низький' }[lv]}</span><b>${esc(t)}</b><p>${esc(p)}</p></div>`).join('');

/* ---------- calculator ---------- */
const C = { v: $('#c-v'), d: $('#c-d'), p: $('#c-p'), cda: $('#c-cda'), s: $('#c-s') };
function calc() {
  const kmh = +C.v.value, v = kmh / 3.6, D = +C.d.value, P = +C.p.value, cda = +C.cda.value * 1e-4, S = +C.s.value;
  $('#c-v-o').textContent = `${kmh} км/год`; $('#c-d-o').textContent = `${nf(D, 1)}″`; $('#c-p-o').textContent = `${nf(P, 1)}″`;
  $('#c-cda-o').textContent = `${C.cda.value} см²`; $('#c-s-o').textContent = `${S}S`;
  const q = 0.5 * 1.225 * v * v, psi = q / 6894.76, drag = q * cda, pa = drag * v, pe = pa / 0.6;
  const vl = S * 3.6, I = pe / vl, Im = I / 4, avail = 4 * 83 * vl;
  const rpm = 900 * vl * 0.9, pReq = v / (rpm / 60 * 0.9) / 0.0254;
  const mach = Math.hypot(Math.PI * D * 0.0254 * rpm / 60, v) / 343;
  const wh = 2.2 * 0.8 * S * 3.7, t = wh / pe * 3600;
  const st = (c, s) => `<div class="s ${c}">${s}</div>`;
  const tiles = [
    [nf(q / 1000, 1), 'кПа', `Динамічний тиск, ${nf(psi, 2)} psi`, psi <= 1 ? st('ok', 'Вистачить датчика на 1 psi') : psi <= 5 ? st('warn', 'Потрібен датчик на 5 psi') : st('bad', 'Більше за 5 psi')],
    [nf(drag, 0), 'Н', `Опір, аеродинамічна потужність ${nf(pa / 1000, 1)} кВт`, ''],
    [nf(pe / 1000, 1), 'кВт', `Електрична потужність. На повній — ${nf(t, 0)} с`, pe <= avail ? st('ok', `Мотори дають до ${nf(avail / 1000, 1)} кВт`) : st('bad', `Більше піку моторів (${nf(avail / 1000, 1)} кВт)`)],
    [nf(I, 0), 'А', `Струм з АКБ, ${nf(Im, 0)} А на мотор`, Im <= 83 ? st('ok', 'У межах піку 83 А') : st('bad', 'Вище піку мотора 83 А')],
    [nf(pReq, 1), '″', `Потрібний крок на ${nf(rpm / 1000, 1)} тис. об/хв`, P >= pReq ? st('ok', `Крок ${nf(P, 1)}″ вистачає`) : st('warn', `Крок ${nf(P, 1)}″ замалий`)],
    [nf(mach, 2), 'M', 'Кінець лопаті з урахуванням швидкості', mach < 0.8 ? st('ok', 'Дозвуковий') : mach < 0.95 ? st('warn', 'Близько до звуку: шум і втрати') : st('bad', 'Звуковий бар\'єр на кінцях')],
  ];
  $('#outs').innerHTML = tiles.map(([vv, u, l, s]) => `<div class="out glass"><div class="v">${vv}<span class="u">${u}</span></div><div class="l">${l}</div>${s}</div>`).join('')
    + '<div class="formula glass">q = ½ρv² · опір = q·CdA · P = опір·v / 0,6 · оберти = 900 × 3,6 В × S × 0,9 · крок = v / (оберти × 0,9) · Мах = √(кінець² + v²) / 343</div>';
}
Object.values(C).forEach((i) => i.addEventListener('input', calc));
calc();

/* ---------- 3D ---------- */
const viewer = $('#viewer'), cv = $('#cv'), tagsEl = $('#tags');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.localClippingEnabled = true;
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(32, 1, 5, 20000);
const ctl = new OrbitControls(cam, cv);
ctl.enableDamping = true; ctl.dampingFactor = 0.08;
scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3f55, 1.5));
const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(500, 900, 700); scene.add(key);
const rim = new THREE.DirectionalLight(0x9db4ff, 0.9); rim.position.set(-700, -200, -500); scene.add(rim);
const fill = new THREE.DirectionalLight(0xffd2a8, 0.5); fill.position.set(-300, 400, 800); scene.add(fill);

// model: z — довга вісь (хвіст 0 → ніс), x — «верх» у горизонтальному польоті. Світ: X ← z, Y ← x, Z ← y
const root = new THREE.Group();
root.matrixAutoUpdate = false;
root.matrix.set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
const orient = new THREE.Group(); orient.add(root); scene.add(orient);
let ang = 0, tAng = 0; // 0 — горизонтально (політ), π/2 — вертикально (старт)
const modelMatrix = (a = ang) => new THREE.Matrix4().makeRotationZ(a).multiply(root.matrix);
const clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0); // ріже ближню половину (світ Z > 0)

const items = []; const byId = {};
let stepIdx = 0, xray = false, cutOn = false, showTags = true, selected = null, extraFocus = null;
const SHELLS = new Set(['01_tail_section_PA6-CF', '02_mid_section_PA6-CF', '03_nose_cone_PETG-clear', '08_launch_pad_PETG']);

function b64(s, T) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); }
function resize() { const w = viewer.clientWidth, h = viewer.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(viewer);

function targetsFor(i) {
  const s = STEPS[i], off = s.off || {}, io = s.idoff || {};
  const foc = extraFocus ? null : s.focus;
  for (const it of items) {
    it.tOff = io[it.id] ?? off[it.g] ?? 0;
    it.tVis = !it.userHidden && (it.g !== 'pad' || !!s.pad);
    let op = it.base;
    if (extraFocus) op = extraFocus.includes(it.id) ? it.base : 0.1;
    else if (foc) op = (foc.includes(it.g) || (s.focusIds || []).includes(it.id)) ? it.base : 0.1;
    if (xray && SHELLS.has(it.id)) op = Math.min(op, 0.12);
    it.tOp = op;
  }
  cutOn = !!s.cut || $('#cut').getAttribute('aria-pressed') === 'true';
}

function cornersOf(list, a) {
  const m = modelMatrix(a), pts = [];
  for (const it of list) {
    const b = it.bb;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) pts.push(new THREE.Vector3(x, y, z + it.tOff).applyMatrix4(m));
  }
  return pts;
}

let tween = null;
function animateTo(fitList, dir, pad = 1.1) {
  const pts = cornersOf(fitList, tAng); if (!pts.length) return;
  const c = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
  const d = (dir ? new THREE.Vector3(...dir) : cam.position.clone().sub(ctl.target)).normalize();
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), d).normalize(), up = new THREE.Vector3().crossVectors(d, right);
  const tv = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), th = tv * cam.aspect;
  let dist = 0;
  for (const p of pts) {
    const r = p.clone().sub(c), depth = r.dot(d);
    dist = Math.max(dist, Math.abs(r.dot(right)) * pad / th + depth, Math.abs(r.dot(up)) * pad / tv + depth);
  }
  dist = Math.max(dist, 260);
  tween = { t0: performance.now(), dur: 950, fromT: ctl.target.clone(), toT: c, fromP: cam.position.clone(), toP: c.clone().add(d.multiplyScalar(dist)),
    fromA: ang, from: items.map((it) => [it.off, it.op]) };
}

function step(i) {
  stepIdx = Math.max(0, Math.min(STEPS.length - 1, i)); extraFocus = null;
  const s = STEPS[stepIdx];
  document.querySelectorAll('#rail button').forEach((b, k) => { if (k === stepIdx) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  $('#st-t').textContent = s.t; $('#st-d').textContent = s.d; $('#st-l').innerHTML = s.l.map((x) => `<li>${esc(x)}</li>`).join('');
  $('#stepno').textContent = `Крок ${stepIdx} з ${STEPS.length - 1}`;
  $('#prev').disabled = stepIdx === 0; $('#next').disabled = stepIdx === STEPS.length - 1;
  $('#cut').setAttribute('aria-pressed', String(!!s.cut));
  tAng = s.upright ? Math.PI / 2 : 0;
  targetsFor(stepIdx);
  const fitList = items.filter((it) => it.tVis && !(s.fitSkip || []).includes(it.g) && (s.focus ? (s.focus.includes(it.g) || (s.focusIds || []).includes(it.id)) : true));
  animateTo(fitList, s.dir || null, s.fit || (s.focus ? 1.35 : 1.04));
  buildTags(s.tags);
}

function focusId(id) {
  const it = byId[id]; if (!it) return;
  if (it.userHidden) { it.userHidden = false; const cb = document.querySelector(`#plist input[data-id="${id}"]`); if (cb) cb.checked = true; }
  extraFocus = [id]; tAng = 0;
  for (const x of items) { x.tOp = id === x.id ? x.base : 0.1; x.tVis = !x.userHidden && (x.g !== 'pad' || !!STEPS[stepIdx].pad || x.id === id); }
  animateTo([it], null, 2.4);
  buildTags([id]); select(id);
}

/* tags: callouts in two side columns with leader lines */
let tagEls = [];
const SVGNS = 'http://www.w3.org/2000/svg';
function buildTags(ids) {
  tagsEl.innerHTML = ''; tagEls = [];
  const svg = document.createElementNS(SVGNS, 'svg'); tagsEl.appendChild(svg);
  for (const id of ids || []) {
    const it = byId[id]; if (!it) continue;
    const el = document.createElement('div'); el.className = 'tg';
    el.innerHTML = `<i style="background:${esc(it.color)}"></i><span>${esc(it.label)}</span>`;
    const ln = document.createElementNS(SVGNS, 'line'), dot = document.createElementNS(SVGNS, 'circle');
    dot.setAttribute('r', 4); dot.setAttribute('fill', it.color);
    svg.append(ln, dot); tagsEl.appendChild(el); tagEls.push({ it, el, ln, dot });
  }
}
const tmpV = new THREE.Vector3();
function placeTags() {
  const w = viewer.clientWidth, h = viewer.clientHeight, top = 44, bot = h - (w < 700 ? 120 : 70), M = 12;
  const live = [];
  for (const t of tagEls) {
    const vis = showTags && t.it.obj.visible && t.it.op > 0.05;
    if (vis) {
      t.it.bb.getCenter(tmpV); tmpV.z += t.it.off; tmpV.applyMatrix4(modelMatrix()).project(cam);
      if (tmpV.z < 1) { t.ax = (tmpV.x * 0.5 + 0.5) * w; t.ay = (-tmpV.y * 0.5 + 0.5) * h; live.push(t); continue; }
    }
    t.el.style.opacity = 0; t.ln.style.opacity = 0; t.dot.style.opacity = 0;
  }
  if (STEPS[stepIdx].rows && !extraFocus) return placeRows(live, w, top, bot, M);
  const cx = live.length ? live.reduce((a, t) => a + t.ax, 0) / live.length : w / 2;
  for (const side of [0, 1]) {
    const col = live.filter((t) => (t.ax >= cx) === !!side).sort((a, b) => a.ay - b.ay);
    let y = top;
    for (const t of col) { t.ly = Math.max(t.ay, y); y = t.ly + 30; }
    let over = (col.length ? col[col.length - 1].ly : 0) - bot;
    for (let k = col.length - 1; k >= 0 && over > 0; k--) { col[k].ly -= over; if (k > 0) over = Math.max(0, col[k - 1].ly + 30 - col[k].ly); }
    for (const t of col) {
      const lw = t.el.offsetWidth, lh = t.el.offsetHeight;
      const lx = side ? w - M - lw : M, ex = side ? lx : lx + lw;
      t.el.style.transform = `translate(${lx}px, ${t.ly - lh / 2}px)`;
      t.ln.setAttribute('x1', t.ax); t.ln.setAttribute('y1', t.ay); t.ln.setAttribute('x2', ex); t.ln.setAttribute('y2', t.ly);
      t.dot.setAttribute('cx', t.ax); t.dot.setAttribute('cy', t.ay);
      t.el.style.opacity = 1; t.ln.style.opacity = 1; t.dot.style.opacity = 1;
    }
  }
}

// широкі горизонтальні види: підписи рядами зверху і знизу
function placeRows(live, w, top, bot, M) {
  const cy = live.reduce((a, t) => a + t.ay, 0) / (live.length || 1);
  for (const band of [0, 1]) {
    const row = live.filter((t) => (t.ay >= cy) === !!band).sort((a, b) => a.ax - b.ax);
    let x = M, line = 0;
    for (const t of row) {
      t.lw = t.el.offsetWidth;
      if (x + t.lw > w - M && x > M) { line++; x = M; }
      t.lx = Math.max(x, Math.min(t.ax - t.lw / 2, w - M - t.lw)); t.line = line; x = t.lx + t.lw + 8;
    }
    for (const t of row) {
      const lh = t.el.offsetHeight, ly = band ? bot - lh - t.line * (lh + 6) : top + t.line * (lh + 6);
      t.el.style.transform = `translate(${t.lx}px, ${ly}px)`;
      const ex = Math.max(t.lx + 6, Math.min(t.ax, t.lx + t.lw - 6));
      t.ln.setAttribute('x1', t.ax); t.ln.setAttribute('y1', t.ay); t.ln.setAttribute('x2', ex); t.ln.setAttribute('y2', band ? ly : ly + lh);
      t.dot.setAttribute('cx', t.ax); t.dot.setAttribute('cy', t.ay);
      t.el.style.opacity = 1; t.ln.style.opacity = 1; t.dot.style.opacity = 1;
    }
  }
}

/* selection */
function select(id) {
  if (selected) { for (const m of selected.mats) if (m.emissive) m.emissive.setHex(0x000000); }
  selected = byId[id] || null;
  document.querySelectorAll('#plist label').forEach((l) => l.classList.toggle('sel', l.dataset.id === id));
  if (!selected) { $('#info').hidden = true; return; }
  for (const m of selected.mats) if (m.emissive) m.emissive.setHex(0x1d3a8a);
  const p = selected.p;
  $('#info').hidden = false;
  $('#in-t').innerHTML = `<i style="background:${esc(p.color)}"></i>${esc(p.label)}`;
  $('#in-d').textContent = p.desc;
  const kv = [GROUPS[p.group] || ''];
  if (!p.ref) { const pr = PRINT[p.id.slice(0, 2)]; kv.push(`Друк: ${pr[0]}`, `${nf(p.volume, 1)} см³`, `≈ ${p.mass} г`); } else kv.push('Покупний компонент (макет)');
  $('#in-kv').innerHTML = kv.filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('');
}

/* load */
fetch('./meshes.json').then((r) => r.json()).then((data) => {
  const q = data.q;
  for (const p of data.parts) {
    const pos = b64(p.pos, Int16Array), f = new Float32Array(pos.length);
    for (let i = 0; i < pos.length; i++) f[i] = pos[i] * q;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(f, 3));
    geo.setIndex(new THREE.BufferAttribute(b64(p.idx, Uint32Array), 1));
    geo.computeVertexNormals(); geo.computeBoundingBox();
    const glassy = p.id.startsWith('03') || p.id === 'ref_window';
    const mat = new THREE.MeshStandardMaterial({ color: p.color, roughness: glassy ? 0.08 : p.ref ? 0.45 : 0.6, metalness: p.id.includes('motor') || p.id.includes('pitot') ? 0.55 : 0.05,
      side: THREE.DoubleSide, transparent: p.opacity < 1, opacity: p.opacity, depthWrite: p.opacity >= 1 });
    const mesh = new THREE.Mesh(geo, mat);
    const obj = new THREE.Group(); obj.add(mesh); const mats = [mat];
    if (!p.ref) {
      const lm = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 });
      obj.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 35), lm)); mats.push(lm);
    }
    root.add(obj);
    const it = { id: p.id, p, g: p.group, label: p.label, color: p.color, obj, mesh, mats, bb: geo.boundingBox, base: p.opacity, off: 0, op: p.opacity, tOff: 0, tOp: p.opacity, tVis: true, userHidden: false };
    mesh.userData.it = it; items.push(it); byId[p.id] = it;
  }
  buildList(); buildPrint(data); buildMass(data);
  $('#load').remove(); resize();
  targetsFor(0);
  for (const it of items) { it.off = it.tOff; it.op = it.tOp; }
  tAng = ang = Math.PI / 2; orient.rotation.z = ang;
  const c = new THREE.Box3().setFromPoints(cornersOf(items.filter((i) => i.tVis), ang)).getCenter(new THREE.Vector3());
  ctl.target.copy(c); cam.position.copy(c).add(new THREE.Vector3(...STEPS[0].dir).normalize().multiplyScalar(1600));
  step(0); tween.dur = 1;
  window.__ready = true;
}).catch((e) => { $('#load').textContent = 'Не вдалося завантажити модель.'; console.error(e); });

function buildList() {
  const order = ['nose', 'sled', 'bat', 'mid', 'cage', 'tail', 'prop', 'pad'];
  $('#plist').innerHTML = order.map((g) => `<div class="gr">${GROUPS[g]}</div>` + items.filter((i) => i.g === g).map((i) =>
    `<label data-id="${esc(i.id)}"><input type="checkbox" checked data-id="${esc(i.id)}" aria-label="Показати: ${esc(i.label)}"><i style="background:${esc(i.color)}"></i><button type="button" data-pick="${esc(i.id)}">${esc(i.label)}</button></label>`).join('')).join('');
  $('#plist').addEventListener('change', (e) => { const it = byId[e.target.dataset.id]; if (it) { it.userHidden = !e.target.checked; it.tVis = !it.userHidden && (it.g !== 'pad' || !!STEPS[stepIdx].pad); } });
  $('#plist').addEventListener('click', (e) => { const id = e.target.dataset?.pick; if (id) { e.preventDefault(); focusId(id); } });
}

function buildPrint(data) {
  let tot = 0, totNoPad = 0;
  const rows = data.parts.filter((p) => !p.ref).map((p, i) => {
    const pr = PRINT[p.id.slice(0, 2)]; tot += p.mass; if (!p.id.startsWith('08')) totNoPad += p.mass;
    return `<tr><td>${i + 1}</td><td><b>${esc(p.label)}</b><br><button class="show" type="button" data-show="${esc(p.id)}">Показати в 3D</button></td><td>${esc(pr[0])}</td><td>${esc(pr[1])}</td><td class="n">${nf(p.volume, 1)}</td><td class="n">${p.mass}</td></tr>`;
  }).join('');
  $('#ptab').innerHTML = rows + `<tr><td></td><td><b>Разом</b></td><td></td><td>без стартового столу ≈ ${nf(totNoPad)} г</td><td></td><td class="n"><b>${nf(tot)}</b></td></tr>`;
  MASS[0][2] = totNoPad;
}

function buildMass() {
  const rows = MASS.slice().sort((a, b) => b[2] - a[2]), max = rows[0][2], tot = rows.reduce((s, r) => s + r[2], 0);
  $('#massbox').innerHTML = rows.map(([n, s, g, est]) => `<div class="mrow" data-tip="${esc(`<b>${n}</b><br>${g} г · ${(g / tot * 100).toFixed(0)} % маси${est ? '<br>оцінка' : ''}`)}">
    <div class="nm">${esc(n)}${s ? `<br><small>${esc(s)}</small>` : ''}</div><div class="tr"><div class="br${est ? ' est' : ''}" style="width:${(g / max * 100).toFixed(1)}%"></div></div><div class="vl">${est ? '≈ ' : ''}${nf(g)} г</div></div>`).join('')
    + `<div class="mtot"><span>Злітна маса</span><span>≈ ${nf(tot)} г</span></div><div class="legend"><span><i></i>CAD або паспорт</span><span><i class="est"></i>оцінка</span></div>`;
  $('#massbox').addEventListener('pointermove', (e) => { const r = e.target.closest('.mrow'); if (r) showTip(r.dataset.tip, e.clientX, e.clientY); else hideTip(); });
  $('#massbox').addEventListener('pointerleave', hideTip);
}

/* ui */
$('#rail').innerHTML = STEPS.map((s, i) => `<button type="button" role="listitem"><b>${i}</b><span>${esc(s.t)}<small>${esc(s.s)}</small></span></button>`).join('');
document.querySelectorAll('#rail button').forEach((b, i) => b.addEventListener('click', () => { stopPlay(); step(i); }));
$('#prev').addEventListener('click', () => { stopPlay(); step(stepIdx - 1); });
$('#next').addEventListener('click', () => { stopPlay(); step(stepIdx + 1); });
const toggle = (btn, fn) => btn.addEventListener('click', () => { const on = btn.getAttribute('aria-pressed') !== 'true'; btn.setAttribute('aria-pressed', String(on)); fn(on); });
toggle($('#xray'), (on) => { xray = on; if (extraFocus) { for (const it of items) if (SHELLS.has(it.id)) it.tOp = on ? Math.min(it.tOp, 0.12) : (extraFocus.includes(it.id) ? it.base : 0.1); } else targetsFor(stepIdx); });
toggle($('#cut'), (on) => { cutOn = on; });
toggle($('#labels'), (on) => { showTags = on; });
$('#fit').addEventListener('click', () => animateTo(items.filter((i) => i.tVis && i.tOp > 0.5), null, 1.1));
let playT = null;
function stopPlay() { clearInterval(playT); playT = null; $('#play').setAttribute('aria-pressed', 'false'); $('#play').textContent = '▶ Авто'; }
$('#play').addEventListener('click', () => {
  if (playT) return stopPlay();
  $('#play').setAttribute('aria-pressed', 'true'); $('#play').textContent = '❚❚ Пауза';
  step(stepIdx >= STEPS.length - 1 ? 0 : stepIdx + 1);
  playT = setInterval(() => { if (stepIdx >= STEPS.length - 1) return stopPlay(); step(stepIdx + 1); }, 4200);
});
document.addEventListener('click', (e) => {
  const id = e.target.closest?.('[data-show]')?.dataset.show; if (!id) return;
  stopPlay(); $('#teardown').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => focusId(id), 350);
});

/* picking */
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = null;
cv.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; ctl.autoRotate = false; });
cv.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const r = cv.getBoundingClientRect(); ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ptr, cam);
  const hits = ray.intersectObjects(items.filter((i) => i.obj.visible).map((i) => i.mesh), false).filter((h) => !cutOn || clip.distanceToPoint(h.point) >= 0);
  const h = hits.find((x) => x.object.userData.it.op > 0.3 && !(xray && SHELLS.has(x.object.userData.it.id))) || hits[0];
  select(h ? h.object.userData.it.id : null);
});
cv.addEventListener('pointermove', (e) => {
  if (e.buttons) return hideTip();
  const r = cv.getBoundingClientRect(); ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ptr, cam);
  const hits = ray.intersectObjects(items.filter((i) => i.obj.visible).map((i) => i.mesh), false).filter((h) => !cutOn || clip.distanceToPoint(h.point) >= 0);
  const h = hits.find((x) => x.object.userData.it.op > 0.3 && !(xray && SHELLS.has(x.object.userData.it.id)));
  if (h) showTip(`<b>${esc(h.object.userData.it.label)}</b><br><span class="muted">Клацніть, щоб дізнатися більше</span>`, e.clientX, e.clientY); else hideTip();
});
cv.addEventListener('pointerleave', hideTip);

/* frame loop */
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function apply(k) {
  for (let n = 0; n < items.length; n++) {
    const it = items[n];
    if (tween && k < 1) { const [o0, p0] = tween.from[n]; it.off = o0 + (it.tOff - o0) * k; it.op = p0 + (it.tOp - p0) * k; } else { it.off = it.tOff; it.op = it.tOp; }
    it.obj.position.z = it.off;
    it.obj.visible = it.tVis && it.op > 0.01;
    const m = it.mats[0], tr = it.op < 0.99;
    if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
    m.opacity = it.op; m.depthWrite = !tr;
    if (it.mats[1]) it.mats[1].opacity = 0.3 * Math.min(1, it.op * 1.4);
    const cp = cutOn ? [clip] : [];
    for (const mm of it.mats) if (mm.clippingPlanes?.length !== cp.length) { mm.clippingPlanes = cp; mm.needsUpdate = true; }
    it.obj.renderOrder = tr ? 2 : 0;
  }
}
(function loop(now) {
  let k = 1;
  if (tween) {
    k = Math.min(1, (now - tween.t0) / tween.dur); const e = ease(k);
    ctl.target.lerpVectors(tween.fromT, tween.toT, e); cam.position.lerpVectors(tween.fromP, tween.toP, e);
    ang = tween.fromA + (tAng - tween.fromA) * e; orient.rotation.z = ang;
    apply(e); if (k >= 1) tween = null;
  } else { ang = tAng; orient.rotation.z = ang; apply(1); }
  ctl.update(); renderer.render(scene, cam); placeTags();
  requestAnimationFrame(loop);
})(performance.now());

window.__step = (i) => { stopPlay(); step(i); };
window.__set = (o) => {
  if ('xray' in o && o.xray !== xray) $('#xray').click();
  if ('cut' in o) { cutOn = o.cut; $('#cut').setAttribute('aria-pressed', String(o.cut)); }
  if ('tags' in o) showTags = o.tags;
  if (o.dir) animateTo(items.filter((i) => i.tVis && i.tOp > 0.5), o.dir, o.pad || 1.08);
  if (o.focus) focusId(o.focus);
};

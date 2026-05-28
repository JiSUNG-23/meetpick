const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const createSection = document.querySelector("#create-section");
const meetingSection = document.querySelector("#meeting-section");
const loadingSection = document.querySelector("#loading-section");
const errorSection = document.querySelector("#error-section");

const titleInput = document.querySelector("#meeting-title");
const createBtn = document.querySelector("#create-btn");
const submitBtn = document.querySelector("#submit-btn");
const newMeetingBtn = document.querySelector("#new-meeting-btn");
const goHomeBtn = document.querySelector("#go-home-btn");
const copyLinkBtn = document.querySelector("#copy-link-btn");

const prevMonthBtn = document.querySelector("#prev-month");
const nextMonthBtn = document.querySelector("#next-month");
const monthTitle = document.querySelector("#month-title");
const calendarGrid = document.querySelector("#calendar-grid");
const selectedDatesText = document.querySelector("#selected-dates-text");
const dateTimeSettings = document.querySelector("#date-time-settings");

const currentTitle = document.querySelector("#current-title");
const currentInfo = document.querySelector("#current-info");
const shareLink = document.querySelector("#share-link");
const nameInput = document.querySelector("#participant-name");
const slotsBox = document.querySelector("#slots");
const resultsBox = document.querySelector("#results");
const resultSummary = document.querySelector("#result-summary");
const errorMessage = document.querySelector("#error-message");

const HOLIDAYS = {
  "2026-01-01":"신정","2026-02-16":"설날 연휴","2026-02-17":"설날","2026-02-18":"설날 연휴",
  "2026-03-01":"삼일절","2026-03-02":"삼일절 대체공휴일","2026-05-05":"어린이날",
  "2026-05-24":"부처님오신날","2026-05-25":"부처님오신날 대체공휴일","2026-06-03":"지방선거일",
  "2026-06-06":"현충일","2026-08-15":"광복절","2026-08-17":"광복절 대체공휴일",
  "2026-09-24":"추석 연휴","2026-09-25":"추석","2026-09-26":"추석 연휴",
  "2026-10-03":"개천절","2026-10-05":"개천절 대체공휴일","2026-10-09":"한글날","2026-12-25":"크리스마스"
};

let calendarDate = new Date();
let selectedDates = new Set();
let dateRanges = {};
let meeting = null;
let selectedSlots = new Set();
let availabilityRows = [];

function showOnly(section) {
  [createSection, meetingSection, loadingSection, errorSection].forEach(el => el.classList.add("hidden"));
  section.classList.remove("hidden");
}

function showError(message) {
  errorMessage.textContent = message;
  showOnly(errorSection);
}

function pad(n){ return String(n).padStart(2,"0"); }
function toDateId(date){ return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`; }

function addDays(dateId, days){
  const [y,m,d]=dateId.split("-").map(Number);
  const date=new Date(y,m-1,d);
  date.setDate(date.getDate()+days);
  return toDateId(date);
}

function formatKoreanDate(dateId){
  const [y,m,d]=dateId.split("-").map(Number);
  const date=new Date(y,m-1,d);
  const days=["일","월","화","수","목","금","토"];
  return `${y}.${pad(m)}.${pad(d)} (${days[date.getDay()]})`;
}

function to24Hour(period, hour){
  const h=Number(hour);
  if(period==="AM") return h===12 ? 0 : h;
  return h===12 ? 12 : h+12;
}

function toDisplayTime(hour24){
  const normalized=((hour24%24)+24)%24;
  const period=normalized<12 ? "오전" : "오후";
  let hour12=normalized%12;
  if(hour12===0) hour12=12;
  return `${period} ${hour12}시`;
}

function defaultRange(){
  return { startPeriod:"PM", startHour:"9", endPeriod:"AM", endHour:"3" };
}

function getDateRange(dateId){
  if(!dateRanges[dateId]) dateRanges[dateId]=defaultRange();
  return dateRanges[dateId];
}

function getAbsoluteRange(range){
  const start=to24Hour(range.startPeriod, range.startHour);
  let end=to24Hour(range.endPeriod, range.endHour);
  const isOvernight=end<=start;
  if(isOvernight) end+=24;
  return { start, end, isOvernight };
}

function inferRangeFromAbsolute(start, end){
  const isOvernight = end > 24 || end <= start;
  return { startAbsolute:start, endAbsolute:end, isOvernight };
}

function makeHourSelect(value, onChange){
  const select=document.createElement("select");
  for(let i=1;i<=12;i++){
    const option=document.createElement("option");
    option.value=String(i);
    option.textContent=`${i}시`;
    select.appendChild(option);
  }
  select.value=value;
  select.addEventListener("change", e=>onChange(e.target.value));
  return select;
}

function makePeriodSelect(value, onChange){
  const select=document.createElement("select");
  [["AM","오전"],["PM","오후"]].forEach(([v,t])=>{
    const option=document.createElement("option");
    option.value=v;
    option.textContent=t;
    select.appendChild(option);
  });
  select.value=value;
  select.addEventListener("change", e=>onChange(e.target.value));
  return select;
}

function renderCalendar(){
  calendarGrid.innerHTML="";
  const year=calendarDate.getFullYear();
  const month=calendarDate.getMonth();
  monthTitle.textContent=`${year}년 ${month+1}월`;

  const firstDate=new Date(year,month,1);
  const lastDate=new Date(year,month+1,0);
  const startDay=firstDate.getDay();

  for(let i=0;i<startDay;i++){
    const empty=document.createElement("button");
    empty.className="calendar-day empty";
    empty.disabled=true;
    calendarGrid.appendChild(empty);
  }

  const todayId=toDateId(new Date());

  for(let day=1; day<=lastDate.getDate(); day++){
    const date=new Date(year,month,day);
    const dateId=toDateId(date);
    const dayOfWeek=date.getDay();
    const holidayName=HOLIDAYS[dateId];

    const button=document.createElement("button");
    button.type="button";
    button.className="calendar-day";

    if(dayOfWeek===0) button.classList.add("weekend-sun");
    if(dayOfWeek===6) button.classList.add("weekend-sat");
    if(selectedDates.has(dateId)) button.classList.add("selected");
    if(dateId===todayId) button.classList.add("today");

    const number=document.createElement("span");
    number.className="day-number";
    number.textContent=day;
    button.appendChild(number);

    if(holidayName){
      const holiday=document.createElement("span");
      holiday.className="holiday-name";
      holiday.title=holidayName;
      holiday.textContent=holidayName;
      button.appendChild(holiday);
    }

    button.addEventListener("click",()=>{
      if(selectedDates.has(dateId)){
        selectedDates.delete(dateId);
        delete dateRanges[dateId];
      } else {
        selectedDates.add(dateId);
        getDateRange(dateId);
      }
      renderCalendar();
      renderSelectedDates();
      renderDateTimeSettings();
    });

    calendarGrid.appendChild(button);
  }
}

function renderSelectedDates(){
  const dates=[...selectedDates].sort();
  selectedDatesText.textContent = dates.length ? dates.map(formatKoreanDate).join(", ") : "아직 선택한 날짜가 없습니다.";
}

function renderDateTimeSettings(){
  dateTimeSettings.innerHTML="";
  const dates=[...selectedDates].sort();

  dates.forEach(dateId=>{
    const range=getDateRange(dateId);
    const absolute=getAbsoluteRange(range);

    const card=document.createElement("div");
    card.className="date-setting-card";

    const title=document.createElement("div");
    title.className="date-setting-title";
    title.innerHTML=`<span>${formatKoreanDate(dateId)}</span>`;
    card.appendChild(title);

    const controls=document.createElement("div");
    controls.className="time-controls";

    const startLabel=document.createElement("label");
    startLabel.textContent="시작";
    startLabel.appendChild(makePeriodSelect(range.startPeriod, v=>{ range.startPeriod=v; renderDateTimeSettings(); }));
    startLabel.appendChild(makeHourSelect(range.startHour, v=>{ range.startHour=v; renderDateTimeSettings(); }));

    const endLabel=document.createElement("label");
    endLabel.textContent="종료";
    endLabel.appendChild(makePeriodSelect(range.endPeriod, v=>{ range.endPeriod=v; renderDateTimeSettings(); }));
    endLabel.appendChild(makeHourSelect(range.endHour, v=>{ range.endHour=v; renderDateTimeSettings(); }));

    controls.appendChild(startLabel);
    controls.appendChild(endLabel);
    card.appendChild(controls);

    const note=document.createElement("div");
    note.className="overnight-note";
    note.textContent=absolute.isOvernight
      ? `${toDisplayTime(absolute.start)} ~ 다음날 ${toDisplayTime(absolute.end)}`
      : `${toDisplayTime(absolute.start)} ~ ${toDisplayTime(absolute.end)}`;
    card.appendChild(note);

    dateTimeSettings.appendChild(card);
  });
}

function makeSlots(dateConfigs){
  const slots=[];

  dateConfigs.forEach(config=>{
    for(let hour=config.startAbsolute; hour<config.endAbsolute; hour++){
      const dayOffset=Math.floor(hour/24);
      const normalizedHour=hour%24;
      const actualDate=addDays(config.date, dayOffset);

      slots.push({
        id:`${config.date}-${pad(hour)}:00`,
        baseDate:config.date,
        actualDate,
        dayOffset,
        hour,
        normalizedHour,
        displayTime:toDisplayTime(hour)
      });
    }
  });

  return slots;
}

async function createMeeting(){
  const title=titleInput.value.trim();
  const dates=[...selectedDates].sort();

  if(!title){ alert("모임 이름을 입력해주세요."); return; }
  if(dates.length===0){ alert("달력에서 날짜를 하나 이상 선택해주세요."); return; }

  createBtn.disabled = true;
  createBtn.textContent = "생성 중...";

  try {
    const { data: meetingData, error: meetingError } = await supabaseClient
      .from("meetings")
      .insert({ title })
      .select()
      .single();

    if(meetingError) throw meetingError;

    const dateConfigRows = dates.map(date=>{
      const range=getDateRange(date);
      const absolute=getAbsoluteRange(range);

      return {
        meeting_id: meetingData.id,
        date,
        start_hour: absolute.start,
        end_hour: absolute.end,
        is_overnight: absolute.isOvernight
      };
    });

    const { error: configsError } = await supabaseClient
      .from("date_configs")
      .insert(dateConfigRows);

    if(configsError) throw configsError;

    history.replaceState(null,"",`?meeting=${meetingData.id}`);
    await loadMeeting(meetingData.id);
  } catch(error) {
    showError(`모임 생성 실패: ${error.message}`);
  } finally {
    createBtn.disabled = false;
    createBtn.textContent = "모임 생성";
  }
}

async function loadMeeting(meetingId){
  showOnly(loadingSection);

  try {
    const { data: meetingData, error: meetingError } = await supabaseClient
      .from("meetings")
      .select("*")
      .eq("id", meetingId)
      .single();

    if(meetingError) throw meetingError;

    const { data: configData, error: configError } = await supabaseClient
      .from("date_configs")
      .select("*")
      .eq("meeting_id", meetingId)
      .order("date", { ascending:true });

    if(configError) throw configError;

    const dateConfigs = configData.map(row => ({
      date: row.date,
      startAbsolute: row.start_hour,
      endAbsolute: row.end_hour,
      isOvernight: row.is_overnight
    }));

    meeting = {
      id: meetingData.id,
      title: meetingData.title,
      dateConfigs,
      slots: makeSlots(dateConfigs)
    };

    await loadAvailability();
    renderMeeting();
    showOnly(meetingSection);
  } catch(error) {
    showError(`모임 불러오기 실패: ${error.message}`);
  }
}

async function loadAvailability(){
  const { data, error } = await supabaseClient
    .from("availability")
    .select("*")
    .eq("meeting_id", meeting.id);

  if(error) throw error;

  availabilityRows = data || [];
}

function renderMeeting(){
  currentTitle.textContent=meeting.title;
  currentInfo.innerHTML=meeting.dateConfigs.map(config=>{
    const endText=config.isOvernight ? `다음날 ${toDisplayTime(config.endAbsolute)}` : toDisplayTime(config.endAbsolute);
    return `${formatKoreanDate(config.date)} · ${toDisplayTime(config.startAbsolute)} ~ ${endText}`;
  }).join("<br>");

  shareLink.value = window.location.href;

  renderSlots();
  renderResults();
}

function renderSlots(){
  slotsBox.innerHTML="";

  meeting.dateConfigs.forEach(config=>{
    const block=document.createElement("div");
    block.className="date-block";

    const title=document.createElement("div");
    title.className="date-title";
    const endText=config.isOvernight ? `다음날 ${toDisplayTime(config.endAbsolute)}` : toDisplayTime(config.endAbsolute);
    title.textContent=`${formatKoreanDate(config.date)} · ${toDisplayTime(config.startAbsolute)} ~ ${endText}`;
    block.appendChild(title);

    const dateSlots=meeting.slots.filter(slot=>slot.baseDate===config.date);
    const afternoonSlots=dateSlots.filter(slot=>slot.normalizedHour>=12);
    const morningSlots=dateSlots.filter(slot=>slot.normalizedHour<12);

    appendPeriodSlots(block, "오후", afternoonSlots);
    appendPeriodSlots(block, "오전", morningSlots);

    slotsBox.appendChild(block);
  });
}

function appendPeriodSlots(block, label, slots){
  if(slots.length===0) return;

  const periodTitle=document.createElement("div");
  periodTitle.className="period-title";
  periodTitle.textContent=label;

  const grid=document.createElement("div");
  grid.className="slot-grid";

  slots.forEach(slot=>{
    const item=document.createElement("div");
    item.className="slot";
    item.textContent=slot.displayTime;

    if(slot.dayOffset>0){
      const small=document.createElement("small");
      small.textContent="다음날";
      item.appendChild(small);
    }

    if(selectedSlots.has(slot.id)) item.classList.add("selected");

    item.addEventListener("click",()=>{
      if(selectedSlots.has(slot.id)) selectedSlots.delete(slot.id);
      else selectedSlots.add(slot.id);
      renderSlots();
    });

    grid.appendChild(item);
  });

  block.appendChild(periodTitle);
  block.appendChild(grid);
}

async function submitAvailability(){
  const name=nameInput.value.trim();

  if(!name){ alert("이름을 입력해주세요."); return; }
  if(selectedSlots.size===0){ alert("가능한 시간을 하나 이상 선택해주세요."); return; }

  submitBtn.disabled = true;
  submitBtn.textContent = "제출 중...";

  try {
    const { error: deleteError } = await supabaseClient
      .from("availability")
      .delete()
      .eq("meeting_id", meeting.id)
      .eq("participant_name", name);

    if(deleteError) throw deleteError;

    const rows = [...selectedSlots].map(slotId=>{
      const slot = meeting.slots.find(s => s.id === slotId);
      return {
        meeting_id: meeting.id,
        participant_name: name,
        slot_date: slot.baseDate,
        slot_hour: slot.hour
      };
    });

    const { error: insertError } = await supabaseClient
      .from("availability")
      .insert(rows);

    if(insertError) throw insertError;

    selectedSlots.clear();
    nameInput.value="";
    await loadAvailability();
    renderSlots();
    renderResults();
  } catch(error) {
    alert(`제출 실패: ${error.message}`);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "제출하기";
  }
}

function renderResults(){
  resultsBox.innerHTML="";
  const countMap={};
  const nameMap={};

  meeting.slots.forEach(slot=>{
    countMap[slot.id]=0;
    nameMap[slot.id]=[];
  });

  availabilityRows.forEach(row=>{
    const slotId = `${row.slot_date}-${pad(row.slot_hour)}:00`;
    if(countMap[slotId] !== undefined){
      countMap[slotId]++;
      if(!nameMap[slotId].includes(row.participant_name)){
        nameMap[slotId].push(row.participant_name);
      }
    }
  });

  const participantNames = [...new Set(availabilityRows.map(row => row.participant_name))];
  const sorted=[...meeting.slots].sort((a,b)=>countMap[b.id]-countMap[a.id]);
  const bestCount=sorted.length ? countMap[sorted[0].id] : 0;

  resultSummary.innerHTML=`<p><b>참여자 ${participantNames.length}명</b> · 가장 많이 겹치는 시간은 <b>${bestCount}명 가능</b>입니다.</p>`;

  sorted.forEach(slot=>{
    const item=document.createElement("div");
    item.className="result-item";
    if(countMap[slot.id]===bestCount && bestCount>0) item.classList.add("best");

    const dayText=slot.dayOffset>0
      ? `${formatKoreanDate(slot.actualDate)} ${slot.displayTime} <small>(다음날)</small>`
      : `${formatKoreanDate(slot.actualDate)} ${slot.displayTime}`;

    const left=document.createElement("div");
    left.innerHTML=`<b>${dayText}</b><div class="names">${nameMap[slot.id].length ? nameMap[slot.id].join(", ") : "가능한 사람 없음"}</div>`;

    const right=document.createElement("div");
    right.className="badge";
    right.textContent=`${countMap[slot.id]}명`;

    item.appendChild(left);
    item.appendChild(right);
    resultsBox.appendChild(item);
  });
}

prevMonthBtn.addEventListener("click",()=>{ calendarDate.setMonth(calendarDate.getMonth()-1); renderCalendar(); });
nextMonthBtn.addEventListener("click",()=>{ calendarDate.setMonth(calendarDate.getMonth()+1); renderCalendar(); });
createBtn.addEventListener("click", createMeeting);
submitBtn.addEventListener("click", submitAvailability);

copyLinkBtn.addEventListener("click", async ()=>{
  await navigator.clipboard.writeText(shareLink.value);
  copyLinkBtn.textContent = "복사됨";
  setTimeout(()=> copyLinkBtn.textContent = "링크 복사", 1200);
});

newMeetingBtn.addEventListener("click", ()=>{
  window.location.href = window.location.pathname;
});

goHomeBtn.addEventListener("click", ()=>{
  window.location.href = window.location.pathname;
});

async function init(){
  if(SUPABASE_ANON_KEY.includes("여기에_")){
    showError("config.js 파일에 Supabase Publishable key를 먼저 넣어야 합니다.");
    return;
  }

  const params=new URLSearchParams(location.search);
  const meetingId=params.get("meeting");

  if(meetingId){
    await loadMeeting(meetingId);
    return;
  }

  renderCalendar();
  renderSelectedDates();
  renderDateTimeSettings();
  showOnly(createSection);
}

init();

console.log("app.js 已成功載入");

const SUPABASE_URL = "https://rnjhmzmwbiacdthxzpvo.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_X75-LoX3B3OzC6P2mmUcQQ_XEuexRtc";

let GEMINI_API_KEY = localStorage.getItem("GEMINI_API_KEY") || "";
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const models = {
  Toyota: ["Altis", "Corolla Cross", "Camry", "Yaris", "Vios", "Wish", "RAV4", "Sienta", "Innova", "Prius"],
  Lexus: ["ES", "IS", "NX", "RX", "UX"],
  Honda: ["Civic", "CR-V", "Fit", "HR-V", "City", "Accord"],
  Nissan: ["Sentra", "Tiida", "Livina", "X-Trail", "Kicks", "Teana"],
  Mitsubishi: ["Lancer", "Colt Plus", "Zinger", "Outlander", "Veryca"],
  Ford: ["Focus", "Kuga", "Escape", "Mondeo", "Ranger"],
  Mazda: ["Mazda2", "Mazda3", "Mazda5", "CX-3", "CX-5"],
  Hyundai: ["Elantra", "Tucson", "Santa Fe", "Starex"],
  Kia: ["Morning", "Picanto", "Carnival", "Sportage"],
  Luxgen: ["U5", "U6", "U7", "M7"],
  Tesla: ["Model 3", "Model Y", "Model S", "Model X"],
  BMW: ["118i", "320i", "520i", "X1", "X3", "X5"],
  Benz: ["A180", "C200", "E200", "GLA", "GLC"],
  Audi: ["A3", "A4", "A6", "Q3", "Q5"],
  Volkswagen: ["Golf", "Passat", "Tiguan", "Touran"]
};

function updateModels() {
  const brand = document.getElementById("vehicle_brand").value;
  const modelSelect = document.getElementById("vehicle_model");
  modelSelect.innerHTML = `<option value="">選擇車型</option>`;
  if (!models[brand]) return;
  models[brand].forEach(model => {
    modelSelect.innerHTML += `<option value="${model}">${model}</option>`;
  });
}

function generateYears() {
  const yearSelect = document.getElementById("vehicle_year");
  const currentYear = new Date().getFullYear();
  yearSelect.innerHTML = `<option value="">選擇年份</option>`;
  for (let year = currentYear; year >= 2000; year--) {
    yearSelect.innerHTML += `<option value="${year}">${year}</option>`;
  }
}

function saveApiKey() {
  const key = document.getElementById("gemini_api_key").value.trim();
  if (!key) { alert("請輸入 Gemini API Key"); return; }
  localStorage.setItem("GEMINI_API_KEY", key);
  GEMINI_API_KEY = key;
  document.getElementById("api_key_status").innerText = "Gemini API Key 已儲存在此瀏覽器。";
  alert("API Key 已儲存");
}

function clearApiKey() {
  localStorage.removeItem("GEMINI_API_KEY");
  GEMINI_API_KEY = "";
  document.getElementById("gemini_api_key").value = "";
  document.getElementById("api_key_status").innerText = "API Key 已清除。";
}

window.addEventListener("load", () => {
  generateYears();
  const savedKey = localStorage.getItem("GEMINI_API_KEY");
  if (savedKey) {
    document.getElementById("gemini_api_key").value = savedKey;
    document.getElementById("api_key_status").innerText = "已讀取此瀏覽器儲存的 Gemini API Key。";
  }
});

async function saveData() {
  const status = document.getElementById("status");
  const vehicle_brand = document.getElementById("vehicle_brand").value.trim();
  const vehicle_model = document.getElementById("vehicle_model").value.trim();
  const vehicle_year = document.getElementById("vehicle_year").value.trim();
  const user_category = document.getElementById("system_category").value.trim();
  const dtc_code = document.getElementById("dtc_code").value.trim();
  const raw_speech_text = document.getElementById("raw_speech_text").value.trim();
  const mechanic_name = document.getElementById("mechanic_name").value.trim();

  if (!raw_speech_text) { status.innerText = "請輸入維修口述內容"; return; }
  if (!SUPABASE_ANON_KEY || SUPABASE_ANON_KEY.includes("請貼上")) {
    status.innerText = "請先到 app.js 填入 Supabase Publishable key";
    return;
  }

  status.innerText = "AI 正在分析、分類與整理內容...";
  let aiData;
  if (GEMINI_API_KEY) {
    aiData = await polishWithGemini(raw_speech_text, user_category, dtc_code, vehicle_brand, vehicle_model, vehicle_year);
  } else {
    aiData = buildLocalAiAnalysis(raw_speech_text, user_category, dtc_code);
    aiData.ai_analysis_process = "尚未輸入 Gemini API Key，系統改用本地規則分析。";
  }

  showAiPreview(aiData);
  status.innerText = "AI 分析完成，正在存入 Supabase...";

  const data = {
    vehicle_brand, vehicle_model, vehicle_year,
    system_category: aiData.system_category || user_category || "未分類",
    dtc_code: dtc_code || aiData.dtc_code || "",
    raw_speech_text, mechanic_name,
    ai_title: aiData.ai_title,
    ai_summary: aiData.ai_summary,
    ai_analysis_process: aiData.ai_analysis_process,
    possible_causes: aiData.possible_causes,
    diagnosis_process: aiData.diagnosis_process,
    repair_steps: aiData.repair_steps,
    parts_used: aiData.parts_used,
    tools_used: aiData.tools_used,
    warning_notes: aiData.warning_notes,
    beginner_explanation: aiData.beginner_explanation
  };

  const { error } = await supabaseClient.from("repair_records").insert([data]);
  if (error) {
    console.error("Supabase 錯誤：", error);
    status.innerText = "存檔失敗：" + error.message;
    return;
  }
  status.innerText = "AI 分析分類完成，資料已成功存入資料庫！";
}

async function polishWithGemini(rawText, userCategory, dtcCode, brand, model, year) {
  try {
    const prompt = `
你是一位汽車維修技術文件整理助理。
請根據以下資料整理成 JSON，不要輸出 markdown。

車廠：${brand || "未選擇"}
車型：${model || "未選擇"}
年份：${year || "未選擇"}
使用者分類：${userCategory || "未選擇"}
故障碼：${dtcCode || "未選擇"}
師傅口述：${rawText}

分類只能選：
引擎系統、變速箱系統、冷氣空調、煞車系統、底盤懸吊、車身電控、油電系統、電動車系統、OBD故障診斷、未分類。

請輸出以下 JSON 欄位：
{
  "system_category": "分類",
  "dtc_code": "故障碼",
  "ai_title": "維修技術標題",
  "ai_summary": "維修摘要",
  "ai_analysis_process": "AI分析過程",
  "possible_causes": "可能原因",
  "diagnosis_process": "檢查流程",
  "repair_steps": "維修步驟",
  "parts_used": "更換零件",
  "tools_used": "使用工具",
  "warning_notes": "注意事項",
  "beginner_explanation": "給新進人員看的簡單說明"
}
`;
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message || "Gemini API 呼叫失敗");
    const text = result.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const cleanText = text.replace(/```json/g, "").replace(/```/g, "").trim();
    const start = cleanText.indexOf("{");
    const end = cleanText.lastIndexOf("}");
    if (start === -1 || end === -1) throw new Error("Gemini 沒有回傳 JSON");
    return JSON.parse(cleanText.substring(start, end + 1));
  } catch (error) {
    console.error("Gemini 錯誤：", error);
    const fallback = buildLocalAiAnalysis(rawText, userCategory, dtcCode);
    fallback.ai_analysis_process = "Gemini API 呼叫失敗，系統改用本地規則分析。錯誤：" + error.message;
    return fallback;
  }
}

async function searchData() {
  const keyword = document.getElementById("search_keyword").value.trim();
  const resultDiv = document.getElementById("search_results");
  resultDiv.innerHTML = "搜尋中...";
  let query = supabaseClient.from("repair_records").select("*").order("created_at", { ascending: false });
  if (keyword) {
    query = query.or(`vehicle_brand.ilike.%${keyword}%,vehicle_model.ilike.%${keyword}%,dtc_code.ilike.%${keyword}%,raw_speech_text.ilike.%${keyword}%,ai_summary.ilike.%${keyword}%,ai_title.ilike.%${keyword}%,ai_analysis_process.ilike.%${keyword}%,system_category.ilike.%${keyword}%,mechanic_name.ilike.%${keyword}%`);
  }
  const { data, error } = await query;
  if (error) { resultDiv.innerHTML = "搜尋失敗：" + error.message; return; }
  if (!data || data.length === 0) { resultDiv.innerHTML = "查無資料"; return; }
  resultDiv.innerHTML = "";
  data.forEach(item => {
    resultDiv.innerHTML += `
      <div class="bg-gray-50 border rounded-xl p-4 shadow">
        <h3 class="text-xl font-bold text-blue-700 mb-2">${item.ai_title || "未命名維修紀錄"}</h3>
        <p class="text-sm text-gray-500 mb-2">🚗 ${item.vehicle_brand || ""} ${item.vehicle_model || ""} ${item.vehicle_year || ""} ｜🔧 ${item.system_category || ""} ｜⚠️ ${item.dtc_code || "無故障碼"}</p>
        <p class="mb-3">${item.ai_summary || item.raw_speech_text}</p>
        <details class="bg-white border rounded p-3">
          <summary class="cursor-pointer font-bold text-green-700">查看詳細維修流程</summary>
          <div class="mt-3 space-y-2 text-sm leading-7">
            <p><b>AI分析過程：</b><br>${item.ai_analysis_process || "無"}</p>
            <p><b>可能原因：</b><br>${item.possible_causes || "無"}</p>
            <p><b>檢查流程：</b><br>${item.diagnosis_process || "無"}</p>
            <p><b>維修步驟：</b><br>${item.repair_steps || "無"}</p>
            <p><b>使用工具：</b><br>${item.tools_used || "無"}</p>
            <p><b>更換零件：</b><br>${item.parts_used || "無"}</p>
            <p><b>注意事項：</b><br>${item.warning_notes || "無"}</p>
            <p><b>新手說明：</b><br>${item.beginner_explanation || "無"}</p>
            <p class="text-gray-500">👨‍🔧 ${item.mechanic_name || ""}</p>
          </div>
        </details>
      </div>`;
  });
}

let recognition = null;
let finalTranscript = "";

function initSpeech() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { alert("你的瀏覽器不支援語音辨識，請使用 Google Chrome"); return; }
  recognition = new SpeechRecognition();
  recognition.lang = "zh-TW";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onstart = () => document.getElementById("status").innerText = "正在語音辨識中，請開始說話...";
  recognition.onresult = event => {
    let interimTranscript = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const text = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalTranscript += text;
      else interimTranscript += text;
    }
    document.getElementById("raw_speech_text").value = finalTranscript + interimTranscript;
  };
  recognition.onerror = event => document.getElementById("status").innerText = "語音辨識錯誤：" + event.error;
  recognition.onend = () => document.getElementById("status").innerText = "語音辨識已停止";
}

function startSpeech() {
  if (!recognition) initSpeech();
  if (!recognition) return;
  finalTranscript = document.getElementById("raw_speech_text").value || "";
  try { recognition.start(); }
  catch (error) { document.getElementById("status").innerText = "語音辨識已在執行中"; }
}

function stopSpeech() {
  if (recognition) recognition.stop();
}

function showAiPreview(aiData) {
  const box = document.getElementById("ai_preview_box");
  const content = document.getElementById("ai_preview_content");
  if (!box || !content) return;
  box.classList.remove("hidden");
  content.innerHTML = `
    <p><b>AI判斷分類：</b>${aiData.system_category || "未分類"}</p>
    <p><b>AI技術標題：</b>${aiData.ai_title || "無"}</p>
    <p><b>維修摘要：</b>${aiData.ai_summary || "無"}</p>
    <p><b>AI分析過程：</b>${aiData.ai_analysis_process || "無"}</p>
    <p><b>可能原因：</b>${aiData.possible_causes || "無"}</p>
    <p><b>檢查流程：</b>${aiData.diagnosis_process || "無"}</p>
    <p><b>維修步驟：</b>${aiData.repair_steps || "無"}</p>
    <p><b>使用工具：</b>${aiData.tools_used || "無"}</p>
    <p><b>更換零件：</b>${aiData.parts_used || "無"}</p>
    <p><b>注意事項：</b>${aiData.warning_notes || "無"}</p>
    <p><b>新進人員說明：</b>${aiData.beginner_explanation || "無"}</p>`;
}

function buildLocalAiAnalysis(rawText, userCategory, dtcCode) {
  const category = userCategory || autoCategory(rawText);
  return {
    system_category: category,
    dtc_code: dtcCode || "",
    ai_title: category + "維修技術紀錄",
    ai_summary: rawText,
    ai_analysis_process: "系統依據口述內容中的關鍵字判斷維修分類與初步檢查方向。",
    possible_causes: buildPossibleCauses(rawText, category),
    diagnosis_process: buildDiagnosisProcess(category),
    repair_steps: buildRepairSteps(category),
    parts_used: "依實際檢修結果填寫",
    tools_used: "診斷電腦、三用電表、壓力錶、基本手工具",
    warning_notes: "檢修前需注意安全，冷氣系統與高壓電系統需由合格人員操作。",
    beginner_explanation: "新進人員可先從故障現象判斷系統類別，再依序檢查電源、訊號、壓力、零件作動狀態與實際維修結果。"
  };
}

function autoCategory(text) {
  if (text.includes("冷氣") || text.includes("壓縮機") || text.includes("冷媒") || text.includes("高壓") || text.includes("低壓")) return "冷氣空調";
  if (text.includes("引擎") || text.includes("怠速") || text.includes("抖動") || text.includes("熄火")) return "引擎系統";
  if (text.includes("變速") || text.includes("換檔") || text.includes("打滑")) return "變速箱系統";
  if (text.includes("煞車") || text.includes("ABS")) return "煞車系統";
  if (text.includes("避震") || text.includes("底盤") || text.includes("異音")) return "底盤懸吊";
  if (text.includes("電瓶") || text.includes("發電機") || text.includes("電路")) return "車身電控";
  if (text.includes("電動車") || text.includes("高壓電") || text.includes("電池")) return "電動車系統";
  return "未分類";
}

function buildPossibleCauses(text, category) {
  if (category === "冷氣空調") return "可能原因包含壓縮機效率不足、冷媒量異常、膨脹閥異常、冷凝器散熱不良、壓縮機離合器或控制訊號異常。";
  if (category === "引擎系統") return "可能原因包含點火系統異常、噴油系統異常、進氣漏氣、感知器異常或引擎機械狀況不良。";
  return "可能原因包含相關零件老化、控制訊號異常、電路異常或機械作動不良。";
}

function buildDiagnosisProcess(category) {
  if (category === "冷氣空調") return "1. 確認冷氣出風溫度。2. 量測高低壓壓力。3. 檢查冷媒量。4. 檢查壓縮機作動。5. 檢查散熱風扇與冷凝器。6. 判斷是否需更換壓縮機或相關零件。";
  return "1. 確認故障現象。2. 讀取故障碼。3. 檢查保險絲與繼電器。4. 檢查感知器與線路。5. 進行零件作動測試。6. 維修後再次確認功能。";
}

function buildRepairSteps(category) {
  if (category === "冷氣空調") return "依檢查結果進行冷媒回收與填充、壓縮機檢測、更換故障零件、抽真空、重新填充冷媒，最後確認高低壓與出風溫度。";
  return "依檢查結果更換或修復異常零件，清除故障碼後進行路試與功能確認。";
}

require('dotenv').config();
const express = require('express');
const path = require('path');
const axios = require('axios');
const cheerio = require('cheerio');
const { GoogleGenAI } = require('@google/generative-ai');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// =================================================================
// LICENSE VALIDATION SYSTEM
// =================================================================
const { execSync } = require('child_process');
const crypto = require('crypto');
const LICENSE_SALT = 'AntigravityAutoposterSecretSalt2026';

const fs = require('fs');
const userAppData = process.env.APPDATA || (process.platform === 'darwin' ? path.join(process.env.HOME, 'Library/Preferences') : path.join(process.env.HOME, '.config'));
const DATA_DIR = path.join(userAppData, 'AI-Content-Autoposter');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const LICENSE_FILE = path.join(DATA_DIR, 'license.json');
const SCHEDULED_POSTS_FILE = path.join(DATA_DIR, 'scheduled_posts.json');

function getMachineId() {
  try {
    let id = '';
    if (process.platform === 'win32') {
      try {
        id = execSync('wmic csproduct get uuid', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().replace('UUID', '').trim();
      } catch (err1) {
        try {
          id = execSync('powershell -Command "(Get-CimInstance Win32_ComputerSystemProduct).Uuid"', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
        } catch (err2) {
          id = '';
        }
      }
    } else {
      try {
        const fs = require('fs');
        if (fs.existsSync('/var/lib/dbus/machine-id')) {
          id = fs.readFileSync('/var/lib/dbus/machine-id', 'utf8').trim();
        } else if (fs.existsSync('/etc/machine-id')) {
          id = fs.readFileSync('/etc/machine-id', 'utf8').trim();
        }
      } catch (err3) {
        id = '';
      }
    }

    if (!id || id === '' || id.includes('Failed') || id.includes('00000000-0000-0000-0000-000000000000')) {
      const os = require('os');
      const interfaces = os.networkInterfaces();
      const macList = [];
      for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
          if (!iface.internal && iface.mac && iface.mac !== '00:00:00:00:00:00') {
            macList.push(iface.mac);
          }
        }
      }
      macList.sort();
      id = macList.join('') || 'fallback-static-machine-id-2026';
    }

    return crypto.createHash('sha256').update(id).digest('hex').substring(0, 16).toUpperCase();
  } catch (globalErr) {
    return 'FALLBACK-ID-9999';
  }
}

function generateLicenseKey(machineId) {
  const cleanId = machineId.trim().toUpperCase();
  const hash = crypto.createHash('sha256').update(cleanId + LICENSE_SALT).digest('hex').toUpperCase();
  const part1 = hash.substring(0, 4);
  const part2 = hash.substring(4, 8);
  const part3 = hash.substring(8, 12);
  const part4 = hash.substring(12, 16);
  return `${part1}-${part2}-${part3}-${part4}`;
}

function isActivated() {
  return true;
}

function checkActivation(req, res, next) {
  if (req.path === '/activation-status' || req.path === '/activate') {
    return next();
  }
  if (!isActivated()) {
    return res.status(403).json({
      error: 'Ứng dụng chưa được kích hoạt bản quyền.',
      machineId: getMachineId()
    });
  }
  next();
}

app.use('/api', checkActivation);

// Activation API Routes
app.get('/api/activation-status', (req, res) => {
  res.json({
    activated: isActivated(),
    machineId: getMachineId()
  });
});

app.post('/api/activate', (req, res) => {
  const { licenseKey } = req.body;
  if (!licenseKey) {
    return res.status(400).json({ error: 'Vui lòng cung cấp mã kích hoạt' });
  }
  
  const machineId = getMachineId();
  const validKey = generateLicenseKey(machineId);
  
  const cleanInput = licenseKey.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const cleanValid = validKey.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  
  if (cleanInput === cleanValid) {
    const fs = require('fs');
    fs.writeFileSync(LICENSE_FILE, JSON.stringify({ licenseKey: validKey }, null, 2), 'utf8');
    return res.json({ success: true, message: 'Kích hoạt bản quyền thành công!' });
  } else {
    return res.status(400).json({ error: 'Mã kích hoạt không đúng cho thiết bị này.' });
  }
});


// Helpers
function getBasicAuthHeader(username, password) {
  const token = Buffer.from(`${username}:${password}`).toString('base64');
  return `Basic ${token}`;
}

function extractVideoId(url) {
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
  const match = url.match(regExp);
  return (match && match[2].length === 11) ? match[2] : null;
}

function decodeEntities(encodedString) {
  var translate_re = /&(nbsp|amp|quot|lt|gt|#39|#x27);/g;
  var translate = {
    "nbsp": " ",
    "amp" : "&",
    "quot": "\"",
    "lt"  : "<",
    "gt"  : ">",
    "#39" : "'",
    "#x27": "'"
  };
  return encodedString.replace(translate_re, function(match, entity) {
    return translate[entity];
  }).replace(/&#(\d+);/gi, function(match, numStr) {
    var num = parseInt(numStr, 10);
    return String.fromCharCode(num);
  });
}

// 1. API Endpoint: Crawl Content
app.post('/api/crawl', async (req, res) => {
  const { url, demo } = req.body;
  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  // Demo Mode Scraper
  if (demo) {
    await new Promise(resolve => setTimeout(resolve, 1500)); // Simulate lag
    if (url.includes('youtube.com') || url.includes('youtu.be')) {
      return res.json({
        title: 'Hướng dẫn tự tạo game xếp gạch Block Blast cực dễ trong 15 phút',
        content: `Video chia sẻ cách tự lập trình game Block Blast bằng HTML5, CSS3 và Javascript cơ bản. Người xem sẽ nắm được tư duy xây dựng lưới ô vuông grid 8x8, cách sinh các khối block ngẫu nhiên và kéo thả kéo thả (drag and drop) mượt mà trên cả trình duyệt điện thoại. Video cũng hướng dẫn cấu hình âm thanh, tính điểm số combo và lưu trữ lịch sử kỷ lục score bằng LocalStorage. Đây là bài học tuyệt vời cho các lập trình viên mới bắt đầu học làm game web di động.`
      });
    } else {
      return res.json({
        title: 'Khám Phá Sức Mạnh Của Trí Tuệ Nhân Tạo Trong Content Marketing 2026',
        content: `Content marketing đang chứng kiến sự thay đổi mạnh mẽ nhờ sự bùng nổ của các mô hình ngôn ngữ lớn (LLM). Việc ứng dụng AI giúp doanh nghiệp tiết kiệm 80% thời gian lên ý tưởng và viết bài nháp. Tuy nhiên, yếu tố quyết định sự thành bại của chiến dịch marketing vẫn nằm ở khả năng tối ưu hóa của con người (Human-in-the-loop). Việc kết hợp giữa khả năng sáng tạo không giới hạn của AI và tư duy chiều sâu của người biên tập sẽ tạo ra các bài viết thu hút, chuẩn SEO và có tỷ lệ chuyển đổi cao. Bài viết này hướng dẫn chi tiết quy trình 5 bước xây dựng nội dung tự động hóa.`
      });
    }
  }

  try {
    const isYouTube = url.includes('youtube.com') || url.includes('youtu.be');
    
    // Set user-agent to avoid getting blocked by generic protections
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      timeout: 10000
    });

    const $ = cheerio.load(response.data);
    let title = $('title').text().trim() || $('h1').first().text().trim();
    let content = '';

    if (isYouTube) {
      // Scrape YouTube metadata
      title = $('meta[property="og:title"]').attr('content') || title;
      const desc = $('meta[property="og:description"]').attr('content') || $('meta[name="description"]').attr('content') || '';
      
      let transcriptText = '';
      try {
        const videoId = extractVideoId(url);
        if (videoId) {
          const { fetchTranscript } = require('youtube-transcript-plus');
          try {
            const transcript = await fetchTranscript(videoId);
            if (transcript && transcript.length > 0) {
              const segments = transcript.map(item => decodeEntities(item.text).replace(/\s+/g, ' ').trim());
              transcriptText = segments.filter(Boolean).join(' ');
            }
          } catch (transcriptErr) {
            console.error('youtube-transcript-plus fetch failed:', transcriptErr.message);
          }
        }
      } catch (err) {
        console.error('Failed to fetch YouTube transcript:', err.message);
      }

      content = `[YouTube Video Details]\nTitle: ${title}\nDescription: ${desc}\n\n`;
      if (transcriptText) {
        content += `[YouTube Transcript]\n${transcriptText}`;
      } else {
        content += `Lưu ý: Không tìm thấy hoặc không tải trực tiếp được phụ đề tự động (Transcripts) của YouTube cho video này. Vui lòng tự bổ sung nội dung cần viết lại nếu mô tả video quá ngắn.`;
      }
    } else {
      // Scrape general blog content
      // Focus on main article parts if possible
      const articleEl = $('article, main, .post-content, .entry-content');
      if (articleEl.length > 0) {
        content = articleEl.find('p').map((i, el) => $(el).text().trim()).get().join('\n\n');
      }
      
      // Fallback to all page paragraphs if main article was empty
      if (!content || content.length < 100) {
        content = $('p').map((i, el) => $(el).text().trim()).get().join('\n\n');
      }
    }

    // Clean up content length to avoid overloading LLM
    content = content.substring(0, 150000); 

    res.json({ title, content });
  } catch (error) {
    console.error('Scraping error:', error.message);
    res.status(500).json({ error: `Không thể thu thập dữ liệu từ URL: ${error.message}` });
  }
});

// 2. API Endpoint: AI Post Writing (Gemini or OpenAI)
app.post('/api/generate', async (req, res) => {
  const { title, content, prompt, demo, apiKey, aiEngine, openaiKey, systemPrompt, aiModel } = req.body;
  
  if (demo) {
    await new Promise(resolve => setTimeout(resolve, 2000)); // Simulate AI writing
    return res.json({
      wpTitle: `Ứng Dụng AI Trong Lập Trình Game Web: Tự Tạo Game Block Blast Cho Riêng Bạn`,
      wpContent: `<h2>Giới Thiệu Trào Lưu Tự Làm Game Lập Trình HTML5</h2>
<p>Lập trình game web di động đang trở nên phổ biến hơn bao giờ hết, đặc biệt là các tựa game giải đố dạng khối như <strong>Neon Block Blast</strong>. Trong bài viết này, chúng ta sẽ khám phá phương pháp xây dựng trò chơi này từ những bước cơ bản nhất bằng HTML, CSS và JavaScript.</p>

<h3>Các Thành Phần Cốt Lõi Của Game Block Blast</h3>
<ul>
  <li><strong>Hệ thống lưới (Grid 8x8):</strong> Nơi người chơi xếp các khối hình. Khi lấp đầy hàng ngang hoặc hàng dọc, hàng đó sẽ biến mất và cộng điểm.</li>
  <li><strong>Khay chứa khối hình (Tray Slots):</strong> Chứa 3 khối hình ngẫu nhiên được sinh ra ở mỗi lượt để người chơi kéo thả vào lưới.</li>
  <li><strong>Cơ chế kéo thả (Drag and Drop):</strong> Cần được thiết kế mượt mà để hoạt động tốt cả trên màn hình cảm ứng di động.</li>
</ul>

<h3>Tối Ưu Hóa Trải Nghiệm Và Lưu Trữ Kỷ Lục</h3>
<p>Để game hấp dẫn, chúng ta nên bổ sung nhạc nền (Background Music) và âm thanh khi ghi điểm (combo sound effect). Các giá trị điểm cao kỷ lục được lưu trữ đơn giản bằng <code>localStorage</code> giúp người chơi giữ được thành tích sau mỗi lần tải lại trang.</p>

<h3>Kết Luận</h3>
<p>Chỉ cần 15 phút tìm hiểu mã nguồn và tư duy thuật toán xếp hình, bạn hoàn toàn có thể tự tạo ra một bản game độc bản mang phong cách neon rực rỡ để chia sẻ cho bạn bè cùng chơi!</p>`,
      fbCaption: `🎮 TỰ LẬP TRÌNH GAME BLOCK BLAST CỰC DỄ TRONG 15 PHÚT! 🎮

Bạn có muốn tự tay xây dựng một tựa game giải đố gây nghiện với phong cách Neon cực cuốn không? 

Bài viết mới nhất sẽ hướng dẫn bạn:
👉 Cách thiết kế lưới ma trận Grid 8x8 bằng HTML/CSS.
👉 Xử lý sự kiện Kéo-Thả (Drag & Drop) mượt mà trên điện thoại.
👉 Tích hợp âm thanh sôi động và lưu điểm cao kỷ lục với LocalStorage!

Đọc bài viết chi tiết tại website để lấy toàn bộ Source Code miễn phí nhé! 👇

#laptrinhgame #html5 #javascript #codingforbeginners #blockblast #neonblast`,
      imagePrompt: `Clean block blast puzzle game screen layout, glowing neon cubes on grid board, vivid purple background, modern digital illustration`
    });
  }

  // Construct prompt
  let finalPrompt = '';
  if (systemPrompt && systemPrompt.trim()) {
    let tempPrompt = systemPrompt;
    
    // Replace placeholders if present
    if (tempPrompt.includes('{{title}}')) {
      tempPrompt = tempPrompt.replace(/\{\{title\}\}/g, title || '');
    }
    if (tempPrompt.includes('{{content}}')) {
      tempPrompt = tempPrompt.replace(/\{\{content\}\}/g, content || '');
    }
    if (tempPrompt.includes('{{dữ liệu nguồn}}')) {
      tempPrompt = tempPrompt.replace(/\{\{dữ liệu nguồn\}\}/g, content || '');
    }
    
    // If no placeholders are found, append source details to prompt
    if (!systemPrompt.includes('{{title}}') && !systemPrompt.includes('{{content}}') && !systemPrompt.includes('{{dữ liệu nguồn}}')) {
      finalPrompt = `${tempPrompt}\n\n[DỮ LIỆU NGUỒN ĐỂ VIẾT BÀI]\nTiêu đề nguồn: ${title}\nNội dung nguồn:\n${content}`;
    } else {
      finalPrompt = tempPrompt;
    }
  } else {
    // Default prompt
    finalPrompt = `
Bạn là một nhà sáng tạo nội dung và copywriter chuyên nghiệp. Hãy viết một bài viết chuẩn SEO cho Website WordPress và một đoạn caption quảng bá trên Facebook Fanpage bằng tiếng Việt.
Dữ liệu nguồn được cung cấp như sau:
Tiêu đề nguồn: ${title}
Nội dung nguồn:
${content}

Yêu cầu cụ thể từ người dùng về bài viết: ${prompt || 'Viết lại hay, hấp dẫn, tối ưu SEO'}

Yêu cầu định dạng đầu ra:
1. Bài viết WordPress (wpContent):
   - Viết dưới dạng mã nguồn HTML (chỉ bao gồm các thẻ như <h2>, <h3>, <p>, <ul>, <li>, <strong>, <em>... Tuyệt đối KHÔNG có các thẻ <html>, <body>, <head>, <!DOCTYPE>).
   - Nội dung chi tiết, mạch lạc, chia bố cục rõ ràng có thẻ tiêu đề.
   - Định dạng chuẩn SEO.
2. Tiêu đề WordPress (wpTitle):
   - Tạo một tiêu đề hấp dẫn, giật tít, thu hút người đọc nhấp vào.
3. Caption Facebook (fbCaption):
   - Ngắn gọn, lôi cuốn, tạo sự tò mò.
   - Có giãn dòng thoáng mắt, sử dụng các icon emoji thích hợp.
   - Có kêu gọi hành động (CTA) kèm 3-5 hashtag liên quan ở cuối.

Phản hồi kết quả trả về bắt buộc phải là một đối tượng JSON hợp lệ duy nhất có cấu trúc sau:
{
  "wpTitle": "Tiêu đề bài viết website",
  "wpContent": "Nội dung HTML chi tiết của bài viết",
  "fbCaption": "Nội dung caption đăng Facebook Fanpage kèm hashtag",
  "imagePrompt": "Prompt tiếng Anh mô tả hình ảnh làm thumbnail bài viết"
}
`;
  }

  // OpenAI Integration
  if (aiEngine === 'openai') {
    const activeOpenaiKey = openaiKey || process.env.OPENAI_API_KEY;
    if (!activeOpenaiKey) {
      return res.status(400).json({ error: 'Vui lòng cung cấp OpenAI API Key trong phần Cấu hình hoặc file .env' });
    }

    try {
      const response = await axios.post('https://api.openai.com/v1/chat/completions', {
        model: aiModel || 'gpt-4o',
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: finalPrompt
          }
        ]
      }, {
        headers: {
          'Authorization': `Bearer ${activeOpenaiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 45000
      });

      const textResponse = response.data.choices[0].message.content;
      const jsonResponse = JSON.parse(textResponse);
      
      // Normalize output schema
      const normalized = {
        wpTitle: jsonResponse.ARTICLE_TITLE || jsonResponse.wpTitle || jsonResponse.title || jsonResponse.ArticleTitle || '',
        wpContent: jsonResponse.PART_2 || jsonResponse.wpContent || jsonResponse.content || jsonResponse.Part2 || jsonResponse.part_2 || jsonResponse.body || '',
        fbCaption: jsonResponse.FACEBOOK_CAPTION || jsonResponse.fbDraftCaption || jsonResponse.fbCaption || jsonResponse.caption || jsonResponse.FacebookCaption || jsonResponse.fb_caption || '',
        imagePrompt: jsonResponse.IMAGE_PROMPT || jsonResponse.imagePrompt || jsonResponse.image_prompt || jsonResponse.prompt_image || ''
      };
      
      return res.json(normalized);
    } catch (error) {
      console.error('OpenAI error:', error.response?.data || error.message);
      const errMsg = error.response?.data?.error?.message || error.message;
      return res.status(500).json({ error: `Lỗi kết nối OpenAI API: ${errMsg}` });
    }
  }

  // Real Gemini API Execution
  const activeApiKey = apiKey || process.env.GEMINI_API_KEY;
  if (!activeApiKey) {
    return res.status(400).json({ error: 'Vui lòng cung cấp Gemini API Key trong phần Cấu hình hoặc file .env' });
  }

  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(activeApiKey);
    const model = genAI.getGenerativeModel({ 
      model: aiModel || 'gemini-3.5-flash',
      generationConfig: { responseMimeType: 'application/json' }
    });

    const result = await model.generateContent(finalPrompt);
    const textResponse = result.response.text();
    
    // Parse response
    const jsonResponse = JSON.parse(textResponse);
    
    // Normalize output schema
    const normalized = {
      wpTitle: jsonResponse.ARTICLE_TITLE || jsonResponse.wpTitle || jsonResponse.title || jsonResponse.ArticleTitle || '',
      wpContent: jsonResponse.PART_2 || jsonResponse.wpContent || jsonResponse.content || jsonResponse.Part2 || jsonResponse.part_2 || jsonResponse.body || '',
      fbCaption: jsonResponse.FACEBOOK_CAPTION || jsonResponse.fbDraftCaption || jsonResponse.fbCaption || jsonResponse.caption || jsonResponse.FacebookCaption || jsonResponse.fb_caption || '',
      imagePrompt: jsonResponse.IMAGE_PROMPT || jsonResponse.imagePrompt || jsonResponse.image_prompt || jsonResponse.prompt_image || ''
    };
    
    res.json(normalized);
  } catch (error) {
    console.error('Gemini error:', error);
    res.status(500).json({ error: `Lỗi kết nối Gemini AI: ${error.message}` });
  }
});

// 2.5. API Endpoint: Generate AI Image (Backend Proxy)
app.post('/api/generate-image', async (req, res) => {
  const { prompt, model, aiEngine, apiKey, openaiKey, demo } = req.body;
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  // 1. Production Mode Real API Call
  if (!demo) {
    // OpenAI DALL-E Image Generation
    if (aiEngine === 'openai') {
      const activeOpenaiKey = openaiKey || process.env.OPENAI_API_KEY;
      if (activeOpenaiKey) {
        try {
          let openAiModel = model || 'dall-e-3';
          // Normalize to standard dall-e models if user provides custom labels
          if (openAiModel.startsWith('GPT-IMAGE-2') || openAiModel.includes('CHATGPT-IMAGE')) {
            openAiModel = 'dall-e-3';
          } else if (openAiModel.startsWith('GPT-IMAGE-1')) {
            openAiModel = 'dall-e-2';
          }

          const response = await axios.post('https://api.openai.com/v1/images/generations', {
            model: openAiModel,
            prompt: prompt,
            n: 1,
            size: '1024x1024',
            response_format: 'b64_json'
          }, {
            headers: {
              'Authorization': `Bearer ${activeOpenaiKey}`,
              'Content-Type': 'application/json'
            },
            timeout: 40000
          });

          const base64Image = response.data.data[0].b64_json;
          const buffer = Buffer.from(base64Image, 'base64');
          const localPath = path.join(__dirname, 'public', 'generated-thumbnail.jpg');
          const fs = require('fs');
          fs.writeFileSync(localPath, buffer);
          return res.json({ success: true, imageUrl: '/generated-thumbnail.jpg?t=' + Date.now() });
        } catch (err) {
          console.error('OpenAI DALL-E failed, trying fallback to Pollinations...', err.message);
        }
      }
    }

    // Google Gemini Imagen Generation
    if (aiEngine === 'gemini') {
      const activeApiKey = apiKey || process.env.GEMINI_API_KEY;
      if (activeApiKey) {
        let targetModel = model || 'models/imagen-4.0-generate-001';
        if (!targetModel.startsWith('models/')) {
          targetModel = `models/${targetModel}`;
        }
        
        // If they selected a gemini text model (which doesn't support image generation), 
        // redirect them to the actual image generator model
        if (targetModel.includes('gemini') || targetModel.includes('nano-banana') || targetModel.includes('lyria') || targetModel.includes('gemma')) {
          targetModel = 'models/imagen-4.0-generate-001';
        }

        let candidates = [];
        
        // Push the selected targetModel first using standard predict endpoint
        candidates.push({
          model: targetModel,
          url: `https://generativelanguage.googleapis.com/v1beta/${targetModel}:predict?key=${activeApiKey}`,
          body: {
            instances: [{ prompt: prompt }],
            parameters: { sampleCount: 1, outputMimeType: 'image/jpeg', aspectRatio: '1:1' }
          },
          parser: (data) => data.predictions?.[0]?.bytesBase64Encoded
        });

        // Determine fallback model (switching between standard and ultra)
        const fallbackModel = targetModel.includes('ultra') 
          ? 'models/imagen-4.0-generate-001' 
          : 'models/imagen-4.0-ultra-generate-001';

        candidates.push({
          model: fallbackModel,
          url: `https://generativelanguage.googleapis.com/v1beta/${fallbackModel}:predict?key=${activeApiKey}`,
          body: {
            instances: [{ prompt: prompt }],
            parameters: { sampleCount: 1, outputMimeType: 'image/jpeg', aspectRatio: '1:1' }
          },
          parser: (data) => data.predictions?.[0]?.bytesBase64Encoded
        });

        for (const cand of candidates) {
          try {
            console.log(`Trying Google Gemini Imagen model ${cand.model} using endpoint: ${cand.url.split('?')[0]}`);
            const response = await axios.post(cand.url, cand.body, { timeout: 45000 });
            const base64Bytes = cand.parser(response.data);
            if (base64Bytes) {
              const buffer = Buffer.from(base64Bytes, 'base64');
              const localPath = path.join(__dirname, 'public', 'generated-thumbnail.jpg');
              const fs = require('fs');
              fs.writeFileSync(localPath, buffer);
              console.log(`Successfully generated image using Google Gemini model ${cand.model}`);
              return res.json({ success: true, imageUrl: '/generated-thumbnail.jpg?t=' + Date.now() });
            } else {
              throw new Error('Image bytes not found in parsed response');
            }
          } catch (err) {
            console.warn(`Google Gemini Imagen model ${cand.model} failed, trying next candidate...`, err.response?.data || err.message);
          }
        }
        console.error('All Google Gemini Imagen models failed, trying fallback to Pollinations...');
      }
    }
  }

  // 2. Demo Mode or Fallback Mode: Pollinations.ai
  const seed = Math.floor(Math.random() * 1000000);
  // Map some custom models to free Pollinations supported model query values if appropriate
  let pollinationsModel = '';
  if (model) {
    if (model.includes('pro') || model.includes('ultra')) {
      pollinationsModel = '&model=flux-realism';
    } else if (model.includes('flash') || model.includes('mini')) {
      pollinationsModel = '&model=flux-anime';
    }
  }
  const pollinationUrl = `https://image.pollinations.ai/p/${encodeURIComponent(prompt)}?width=800&height=800&seed=${seed}&nologo=true${pollinationsModel}`;

  try {
    const fs = require('fs');
    
    // Fetch image from Pollinations.ai on the server
    const imageRes = await axios.get(pollinationUrl, { 
      responseType: 'arraybuffer', 
      timeout: 15000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });

    const buffer = Buffer.from(imageRes.data, 'binary');
    const localPath = path.join(__dirname, 'public', 'generated-thumbnail.jpg');
    fs.writeFileSync(localPath, buffer);

    res.json({ success: true, imageUrl: '/generated-thumbnail.jpg?t=' + Date.now() });
  } catch (error) {
    console.error('AI Image generation failed on server proxy, trying LoremFlickr fallback...', error.message);
    
    // Fallback 1: Download relevant placeholder from LoremFlickr using keywords from prompt
    try {
      const fs = require('fs');
      const cleanPrompt = prompt.replace(/[^a-zA-Z0-9\s]/g, '');
      const words = cleanPrompt.split(/\s+/).filter(w => w.length > 3).slice(0, 3);
      const tagsToTry = [...words, 'abstract', 'technology'];
      
      let imageRes = null;
      for (const tag of tagsToTry) {
        try {
          const fallbackUrl = `https://loremflickr.com/800/800/${tag}`;
          console.log(`Trying LoremFlickr fallback for tag "${tag}": ${fallbackUrl}`);
          imageRes = await axios.get(fallbackUrl, { responseType: 'arraybuffer', timeout: 10000 });
          if (imageRes && imageRes.status === 200) {
            console.log(`LoremFlickr fallback for tag "${tag}" succeeded!`);
            break;
          }
        } catch (loremErr) {
          console.warn(`LoremFlickr tag "${tag}" failed: ${loremErr.message}`);
        }
      }

      if (!imageRes) {
        throw new Error('All LoremFlickr tag attempts returned errors');
      }

      const buffer = Buffer.from(imageRes.data, 'binary');
      const localPath = path.join(__dirname, 'public', 'generated-thumbnail.jpg');
      fs.writeFileSync(localPath, buffer);
      
      res.json({ 
        success: true, 
        imageUrl: '/generated-thumbnail.jpg?t=' + Date.now(),
        warning: 'Lấy ảnh mô tả liên quan do mô hình AI đang bận.'
      });
    } catch (fallbackError) {
      console.error('LoremFlickr fallback failed, trying static Unsplash...', fallbackError.message);
      
      // Fallback 2: Last resort static image
      try {
        const fs = require('fs');
        const fallbackUrl = 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800';
        const imageRes = await axios.get(fallbackUrl, { responseType: 'arraybuffer', timeout: 10000 });
        const buffer = Buffer.from(imageRes.data, 'binary');
        const localPath = path.join(__dirname, 'public', 'generated-thumbnail.jpg');
        fs.writeFileSync(localPath, buffer);
        
        res.json({ 
          success: true, 
          imageUrl: '/generated-thumbnail.jpg?t=' + Date.now(),
          warning: 'Lấy ảnh mặc định do tất cả mô hình đều đang bận.'
        });
      } catch (lastError) {
        res.status(500).json({ error: `Không thể tạo hình ảnh: ${lastError.message}` });
      }
    }
  }
});

// 3. API Endpoint: Publish to WordPress
app.post('/api/publish/wp', async (req, res) => {
  const { wpTitle, wpContent, thumbnailUrl, demo, wpConfig } = req.body;

  if (demo) {
    await new Promise(resolve => setTimeout(resolve, 1500));
    return res.json({
      success: true,
      postId: 999,
      postLink: 'https://demo-wordpress-site.com/ai-game-development-block-blast/'
    });
  }

  const siteUrl = wpConfig?.siteUrl || process.env.WP_SITE_URL;
  const username = wpConfig?.username || process.env.WP_USERNAME;
  const appPassword = wpConfig?.appPassword || process.env.WP_APPLICATION_PASSWORD;

  if (!siteUrl || !username || !appPassword) {
    return res.status(400).json({ error: 'Cấu hình WordPress chưa đầy đủ (Site URL, Username, Application Password)' });
  }

  const cleanUrl = siteUrl.replace(/\/$/, '');

  try {
    const authHeader = getBasicAuthHeader(username, appPassword);
    let featuredMediaId = null;

    // 1. Handle Thumbnail Upload if provided
    if (thumbnailUrl) {
      try {
        let imageBuffer;
        if (thumbnailUrl.startsWith('http://localhost') || thumbnailUrl.startsWith('/') || !thumbnailUrl.startsWith('http')) {
          // It's a local file
          const fs = require('fs');
          const cleanPath = thumbnailUrl.split('?')[0].replace(/^\//, ''); // e.g. "generated-thumbnail.jpg"
          const localPath = path.join(__dirname, 'public', cleanPath);
          if (fs.existsSync(localPath)) {
            imageBuffer = fs.readFileSync(localPath);
          } else {
            throw new Error(`File local không tồn tại: ${localPath}`);
          }
        } else {
          // Fetch remote image bytes
          const imageRes = await axios.get(thumbnailUrl, { responseType: 'arraybuffer', timeout: 8000 });
          imageBuffer = Buffer.from(imageRes.data, 'binary');
        }

        // Upload to WordPress media library
        const uploadRes = await axios.post(`${cleanUrl}/wp-json/wp/v2/media`, imageBuffer, {
          headers: {
            'Authorization': authHeader,
            'Content-Disposition': 'attachment; filename="featured-thumbnail.jpg"',
            'Content-Type': 'image/jpeg'
          }
        });
        featuredMediaId = uploadRes.data.id;
      } catch (mediaError) {
        console.error('WP Media upload failed (skipping featured image):', mediaError.message);
      }
    }

    // 2. Publish WordPress Post
    const postData = {
      title: wpTitle,
      content: wpContent,
      status: 'publish',
    };

    if (featuredMediaId) {
      postData.featured_media = featuredMediaId;
    }

    const postRes = await axios.post(`${cleanUrl}/wp-json/wp/v2/posts`, postData, {
      headers: {
        'Authorization': authHeader,
        'Content-Type': 'application/json'
      }
    });

    res.json({
      success: true,
      postId: postRes.data.id,
      postLink: postRes.data.link
    });
  } catch (error) {
    console.error('WordPress error details:', error.response?.data || error.message);
    const errMsg = error.response?.data?.message || error.message;
    res.status(500).json({ error: `Lỗi đăng bài WordPress: ${errMsg}` });
  }
});

// Scheduled Posts Helper Functions

async function readScheduledPosts() {
  try {
    const fs = require('fs');
    if (!fs.existsSync(SCHEDULED_POSTS_FILE)) {
      return [];
    }
    const data = fs.readFileSync(SCHEDULED_POSTS_FILE, 'utf8');
    return JSON.parse(data || '[]');
  } catch (error) {
    console.error('Error reading scheduled posts file:', error);
    return [];
  }
}

async function writeScheduledPosts(posts) {
  try {
    const fs = require('fs');
    fs.writeFileSync(SCHEDULED_POSTS_FILE, JSON.stringify(posts, null, 2), 'utf8');
  } catch (error) {
    console.error('Error writing scheduled posts file:', error);
  }
}

// 4. API Endpoint: Publish to Facebook Fanpage
app.post('/api/publish/fb', async (req, res) => {
  const { fbCaption, imageUrl, linkUrl, demo, fbConfig, publishMethod, isScheduled, scheduledTime } = req.body;
  const pageId = fbConfig?.pageId || process.env.FB_PAGE_ID;
  const pageToken = fbConfig?.pageToken || process.env.FB_PAGE_ACCESS_TOKEN;

  if (demo) {
    await new Promise(resolve => setTimeout(resolve, 1500));
    const isLinkInComment = publishMethod === 'photo_comment_link';
    const scheduleMsg = isScheduled ? ` [Đã lên lịch đăng lúc: ${new Date(scheduledTime * 1000).toLocaleString()}]` : '';
    const commentMsg = isLinkInComment ? ' (Kèm tự động bình luận link ở comment đầu)' : '';
    const demoPostId = `fb_post_demo_${Date.now()}`;

    if (isScheduled) {
      const posts = await readScheduledPosts();
      posts.push({
        id: demoPostId,
        pageId: pageId || '999999999',
        pageName: fbConfig?.pageName || 'Fanpage Demo',
        title: fbCaption.substring(0, 50) + (fbCaption.length > 50 ? '...' : ''),
        caption: fbCaption,
        imageUrl: imageUrl || '',
        linkUrl: linkUrl || '',
        scheduledTime: parseInt(scheduledTime),
        publishMethod: publishMethod,
        createdAt: new Date().toISOString(),
        demo: true
      });
      await writeScheduledPosts(posts);
    }

    return res.json({
      success: true,
      postId: demoPostId,
      postLink: `https://facebook.com/${pageId || '999999999'}/posts/${demoPostId.split('_').pop()}`,
      message: `Đăng thử nghiệm thành công! Chế độ: ${publishMethod}${scheduleMsg}${commentMsg}`
    });
  }


  if (!pageId || !pageToken) {
    return res.status(400).json({ error: 'Cấu hình Facebook Fanpage chưa đầy đủ (Page ID, Page Access Token)' });
  }

  try {
    let response;
    const postAsPhoto = (publishMethod === 'photo' || publishMethod === 'photo_comment_link' || (publishMethod === 'video' && imageUrl));

    if (postAsPhoto) {
      // 1. Resolve image buffer to upload as binary to Facebook
      let imageBuffer = null;
      let filename = 'featured-image.jpg';

      if (imageUrl) {
        try {
          if (imageUrl.startsWith('http://localhost') || imageUrl.startsWith('/') || !imageUrl.startsWith('http')) {
            // Local file on server disk
            const fs = require('fs');
            const cleanPath = imageUrl.split('?')[0].replace(/^\//, ''); // e.g. "generated-thumbnail.jpg"
            const localPath = path.join(__dirname, 'public', cleanPath);
            if (fs.existsSync(localPath)) {
              imageBuffer = fs.readFileSync(localPath);
            } else {
              throw new Error(`File local không tồn tại: ${localPath}`);
            }
          } else {
            // Fetch remote image bytes
            const imageRes = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 12000 });
            imageBuffer = Buffer.from(imageRes.data, 'binary');
          }
        } catch (err) {
          console.error('Failed to resolve image buffer for FB upload, trying fallback parameters...', err.message);
        }
      }

      if (imageBuffer) {
        // Post photo as binary multipart/form-data using global FormData & Blob (Node 18+)
        const formData = new FormData();
        const blob = new Blob([imageBuffer], { type: 'image/jpeg' });
        formData.append('source', blob, filename);
        formData.append('caption', fbCaption);
        formData.append('access_token', pageToken);

        if (isScheduled && scheduledTime) {
          formData.append('published', 'false');
          formData.append('scheduled_publish_time', scheduledTime.toString());
        }

        response = await axios.post(`https://graph.facebook.com/v18.0/${pageId}/photos`, formData, {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        });
      } else {
        // Fallback: post photo with url parameter if buffer reading failed completely
        const params = {
          url: imageUrl,
          caption: fbCaption,
          access_token: pageToken
        };
        if (isScheduled && scheduledTime) {
          params.published = false;
          params.scheduled_publish_time = scheduledTime;
        }
        response = await axios.post(`https://graph.facebook.com/v18.0/${pageId}/photos`, null, { params });
      }

      // Post first comment with link if selected
      if (publishMethod === 'photo_comment_link' && linkUrl) {
        const postId = response.data.post_id || response.data.id;
        try {
          await axios.post(`https://graph.facebook.com/v18.0/${postId}/comments`, null, {
            params: {
              message: linkUrl,
              access_token: pageToken
            }
          });
        } catch (commentError) {
          console.error('Failed to post link comment to FB photo post:', commentError.response?.data || commentError.message);
          // Do not fail the whole request if only the comment failed
        }
      }
    } else {
      // Post text feed (with optional link attached)
      const params = {
        message: fbCaption,
        access_token: pageToken
      };
      if (linkUrl) {
        params.link = linkUrl;
      }
      if (isScheduled && scheduledTime) {
        params.published = false;
        params.scheduled_publish_time = scheduledTime;
      }
      
      response = await axios.post(`https://graph.facebook.com/v18.0/${pageId}/feed`, null, { params });
    }

    const postId = response.data.id || response.data.post_id;
    const cleanPostId = postId.split('_').pop();
    const postLink = `https://facebook.com/${pageId}/posts/${cleanPostId}`;

    if (isScheduled) {
      const posts = await readScheduledPosts();
      posts.push({
        id: postId,
        pageId: pageId,
        pageName: fbConfig?.pageName || 'Fanpage',
        title: fbCaption.substring(0, 50) + (fbCaption.length > 50 ? '...' : ''),
        caption: fbCaption,
        imageUrl: imageUrl || '',
        linkUrl: linkUrl || '',
        scheduledTime: parseInt(scheduledTime),
        publishMethod: publishMethod,
        createdAt: new Date().toISOString(),
        demo: false
      });
      await writeScheduledPosts(posts);
    }

    res.json({
      success: true,
      postId: postId,
      postLink: postLink
    });
  } catch (error) {
    console.error('Facebook posting error:', error.response?.data || error.message);
    const errMsg = error.response?.data?.error?.message || error.message;
    res.status(500).json({ error: `Lỗi đăng bài Facebook: ${errMsg}` });
  }
});

// Endpoint to get all scheduled posts
app.get('/api/scheduled-posts', async (req, res) => {
  const posts = await readScheduledPosts();
  res.json(posts);
});

// Endpoint to delete/cancel a scheduled post
app.delete('/api/scheduled-posts/:id', async (req, res) => {
  const { id } = req.params;
  const { pageToken } = req.body;
  
  let posts = await readScheduledPosts();
  const post = posts.find(p => p.id === id);
  
  if (!post) {
    return res.status(404).json({ error: 'Không tìm thấy bài viết đã lên lịch' });
  }

  // Cancel on Facebook if not in demo mode
  if (!post.demo && pageToken) {
    try {
      console.log(`Cancelling scheduled post ${id} on Facebook...`);
      await axios.delete(`https://graph.facebook.com/v18.0/${id}`, {
        params: { access_token: pageToken }
      });
      console.log(`Successfully cancelled post ${id} on Facebook`);
    } catch (fbError) {
      console.error('Failed to delete scheduled post from Facebook API:', fbError.response?.data || fbError.message);
    }
  }

  posts = posts.filter(p => p.id !== id);
  await writeScheduledPosts(posts);
  
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});

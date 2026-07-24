from fastapi import FastAPI, APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, EmailStr, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timedelta, timezone
import jwt
from passlib.context import CryptContext

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Optional LLM (only used for AI Tutor)
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')
try:
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    _LLM_AVAILABLE = bool(EMERGENT_LLM_KEY)
except Exception:
    LlmChat = None  # type: ignore
    UserMessage = None  # type: ignore
    _LLM_AVAILABLE = False

# MongoDB
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT
JWT_SECRET = os.environ.get('JWT_SECRET', 'yks-error-notebook-secret-key-change-me')
JWT_ALG = 'HS256'
ACCESS_TOKEN_HOURS = 24 * 30  # 30 days

pwd_ctx = CryptContext(schemes=['bcrypt'], deprecated='auto')
oauth2_scheme = OAuth2PasswordBearer(tokenUrl='/api/auth/login', auto_error=False)

app = FastAPI()
api_router = APIRouter(prefix='/api')

# ---------- YKS constants ----------
YKS_COURSES: Dict[str, List[str]] = {
    'TYT Matematik': ['Temel Kavramlar', 'Sayı Basamakları', 'Bölme-Bölünebilme', 'EBOB-EKOK', 'Rasyonel Sayılar', 'Basit Eşitsizlikler', 'Mutlak Değer', 'Üslü Sayılar', 'Köklü Sayılar', 'Çarpanlara Ayırma', 'Oran-Orantı', 'Denklem Çözme', 'Problemler', 'Kümeler', 'Fonksiyonlar', 'Permütasyon-Kombinasyon', 'Olasılık', 'İstatistik'],
    'TYT Geometri': ['Doğruda Açılar', 'Üçgende Açılar', 'Özel Üçgenler', 'Dik Üçgen', 'İkizkenar Üçgen', 'Eşkenar Üçgen', 'Açıortay', 'Kenarortay', 'Çokgenler', 'Dörtgenler', 'Paralelkenar', 'Eşkenar Dörtgen', 'Yamuk', 'Deltoid', 'Çember ve Daire', 'Analitik Geometri', 'Katı Cisimler'],
    'TYT Türkçe': ['Sözcükte Anlam', 'Cümlede Anlam', 'Paragraf', 'Ses Bilgisi', 'Yazım Kuralları', 'Noktalama', 'Sözcük Yapısı', 'Sözcük Türleri', 'İsim', 'Sıfat', 'Zarf', 'Zamir', 'Edat-Bağlaç-Ünlem', 'Fiil', 'Fiilde Çatı', 'Cümle Ögeleri', 'Cümle Türleri', 'Anlatım Bozukluğu'],
    'TYT Fizik': ['Fizik Bilimine Giriş', 'Madde ve Özellikleri', 'Sıvıların Kaldırma Kuvveti', 'Basınç', 'Isı ve Sıcaklık', 'Elektrostatik', 'Elektrik Akımı', 'Manyetizma', 'Hareket', 'Dinamik', 'İş-Güç-Enerji', 'Optik', 'Dalgalar'],
    'TYT Kimya': ['Kimya Bilimi', 'Atom ve Yapısı', 'Periyodik Sistem', 'Kimyasal Türler Arası Etkileşim', 'Maddenin Halleri', 'Doğa ve Kimya', 'Kimyanın Temel Kanunları', 'Asit-Baz-Tuz', 'Karışımlar', 'Endüstride Kimya'],
    'TYT Biyoloji': ['Canlıların Ortak Özellikleri', 'Canlıların Temel Bileşenleri', 'Hücre', 'Canlıların Sınıflandırılması', 'Hücrede Bölünme', 'Kalıtım', 'Ekosistem'],
    'TYT Tarih': ['Tarih Bilimi', 'İlk Türk Devletleri', 'İslam Tarihi', 'Türk-İslam Tarihi', 'Osmanlı Kuruluş', 'Osmanlı Yükselme', 'Osmanlı Duraklama', 'Osmanlı Gerileme', 'Osmanlı Dağılma', 'Kurtuluş Savaşı', 'Atatürk İlkeleri', 'Çağdaş Türk ve Dünya Tarihi'],
    'TYT Coğrafya': ['Doğa ve İnsan', 'Dünyanın Şekli ve Hareketleri', 'Coğrafi Konum', 'Harita Bilgisi', 'İklim', 'Yer Şekilleri', 'Nüfus', 'Yerleşme', 'Türkiye Coğrafyası', 'Çevre ve Toplum'],
    'TYT Felsefe': ['Felsefeye Giriş', 'Bilgi Felsefesi', 'Bilim Felsefesi', 'Varlık Felsefesi', 'Ahlak Felsefesi', 'Sanat Felsefesi', 'Din Felsefesi', 'Siyaset Felsefesi', 'Mantık', 'Psikoloji', 'Sosyoloji'],
    'AYT Matematik': ['Fonksiyonlar', 'Polinomlar', 'İkinci Dereceden Denklemler', 'Karmaşık Sayılar', 'Eşitsizlikler', 'Logaritma', 'Diziler', 'Limit', 'Türev', 'İntegral'],
    'AYT Geometri': ['Çember ve Daire', 'Analitik Geometri', 'Katı Cisimler', 'Uzay Geometri', 'Dönüşüm Geometrisi'],
    'AYT Fizik': ['Vektörler', 'Kuvvet-Tork-Denge', 'Kütle Merkezi', 'Basit Makineler', 'Hareket', 'Atışlar', 'İtme-Momentum', 'Elektrik Alan', 'Manyetik Alan', 'İndüksiyon', 'Dalga Mekaniği', 'Atom Fiziği', 'Modern Fizik'],
    'AYT Kimya': ['Modern Atom Teorisi', 'Gazlar', 'Sıvı Çözeltiler', 'Kimyasal Tepkimelerde Enerji', 'Kimyasal Tepkimelerde Hız', 'Kimyasal Tepkimelerde Denge', 'Asit-Baz Dengesi', 'Çözünürlük Dengesi', 'Elektrokimya', 'Organik Kimya'],
    'AYT Biyoloji': ['Sinir Sistemi', 'Endokrin Sistem', 'Duyu Organları', 'Destek ve Hareket', 'Sindirim', 'Dolaşım', 'Solunum', 'Boşaltım', 'Üreme', 'Komünite Ekolojisi', 'Popülasyon Ekolojisi', 'Genden Proteine', 'Nükleik Asitler', 'Genetik Mühendisliği', 'Bitki Biyolojisi'],
    'AYT Edebiyat': ['Anlam Bilgisi', 'Şiir Bilgisi', 'Edebi Sanatlar', 'İslamiyet Öncesi Türk Edebiyatı', 'Halk Edebiyatı', 'Divan Edebiyatı', 'Tanzimat Edebiyatı', 'Servet-i Fünun', 'Fecr-i Ati', 'Milli Edebiyat', 'Cumhuriyet Dönemi', 'Roman-Hikaye-Tiyatro'],
    'AYT Tarih': ['Tarih ve Zaman', 'İnsanlığın İlk Dönemleri', 'Orta Çağda Dünya', 'İlk ve Orta Çağlarda Avrasya', 'İslam Medeniyeti', 'Türk-İslam Devletleri', 'Beylikten Devlete', 'Dünya Gücü Osmanlı', 'Yeni Çağda Avrupa', 'Osmanlı Devleti Değişim', 'İnkılap Tarihi'],
    'AYT Coğrafya': ['Ekosistem ve Biyoçeşitlilik', 'Nüfus Politikaları', 'Şehir ve Ekonomi', 'Türkiye Ekonomisi', 'Bölgeler ve Ülkeler', 'Çevre ve Toplum'],
    'AYT Felsefe': ['MÖ 6-MS 2 Felsefe', 'MS 2-15 Felsefe', '15-17 Felsefe', '18-19 Felsefe', '20. Yüzyıl Felsefesi'],
}

ERROR_REASONS = ['Bilgi Eksikliği', 'İşlem Hatası', 'Süre Yetmedi', 'Dikkatsizlik']

# ÖSYM Yayınevi listesi
PUBLISHERS = ['3D', 'Bilgi Sarmal', 'Orijinal', 'Karekök', 'Aydın', 'Palme', 'Diğer']

# Zorluk seviyeleri
DIFFICULTIES = ['Kolay', 'Orta', 'Zor']

# Topic priority tags. Anything not listed defaults to 'Orta Öncelik'.
HIGH_PRIORITY_TOPICS = {
    'TYT Matematik': ['Problemler', 'Fonksiyonlar', 'Denklem Çözme', 'Kümeler', 'Rasyonel Sayılar', 'Üslü Sayılar', 'Köklü Sayılar', 'Çarpanlara Ayırma', 'Olasılık', 'Permütasyon-Kombinasyon'],
    'TYT Geometri': ['Üçgende Açılar', 'Dik Üçgen', 'Özel Üçgenler', 'Çember ve Daire', 'Dörtgenler', 'Analitik Geometri'],
    'TYT Türkçe': ['Paragraf', 'Sözcükte Anlam', 'Cümlede Anlam', 'Anlatım Bozukluğu'],
    'TYT Fizik': ['Hareket', 'Dinamik', 'İş-Güç-Enerji', 'Elektrik Akımı', 'Basınç'],
    'TYT Kimya': ['Atom ve Yapısı', 'Periyodik Sistem', 'Kimyasal Türler Arası Etkileşim', 'Asit-Baz-Tuz'],
    'TYT Biyoloji': ['Hücre', 'Kalıtım', 'Canlıların Temel Bileşenleri'],
    'TYT Tarih': ['Osmanlı Kuruluş', 'Osmanlı Yükselme', 'Kurtuluş Savaşı', 'Atatürk İlkeleri'],
    'TYT Coğrafya': ['İklim', 'Yer Şekilleri', 'Türkiye Coğrafyası', 'Nüfus'],
    'TYT Felsefe': ['Bilgi Felsefesi', 'Ahlak Felsefesi', 'Mantık'],
    'AYT Matematik': ['Türev', 'İntegral', 'Limit', 'Fonksiyonlar', 'Logaritma', 'Polinomlar', 'İkinci Dereceden Denklemler'],
    'AYT Geometri': ['Analitik Geometri', 'Çember ve Daire', 'Katı Cisimler'],
    'AYT Fizik': ['Elektrik Alan', 'Manyetik Alan', 'Dalga Mekaniği', 'Hareket', 'Kuvvet-Tork-Denge'],
    'AYT Kimya': ['Kimyasal Tepkimelerde Denge', 'Asit-Baz Dengesi', 'Organik Kimya', 'Kimyasal Tepkimelerde Hız', 'Modern Atom Teorisi'],
    'AYT Biyoloji': ['Sinir Sistemi', 'Genden Proteine', 'Kalıtım', 'Nükleik Asitler', 'Dolaşım'],
    'AYT Edebiyat': ['Divan Edebiyatı', 'Cumhuriyet Dönemi', 'Milli Edebiyat', 'Tanzimat Edebiyatı'],
    'AYT Tarih': ['İnkılap Tarihi', 'Osmanlı Devleti Değişim', 'Dünya Gücü Osmanlı'],
    'AYT Coğrafya': ['Türkiye Ekonomisi', 'Şehir ve Ekonomi', 'Bölgeler ve Ülkeler'],
    'AYT Felsefe': ['20. Yüzyıl Felsefesi', '15-17 Felsefe'],
}

LOW_PRIORITY_TOPICS = {
    'TYT Matematik': ['Temel Kavramlar', 'Sayı Basamakları'],
    'TYT Geometri': ['Deltoid'],
    'TYT Türkçe': ['Edat-Bağlaç-Ünlem'],
    'TYT Felsefe': ['Sosyoloji', 'Psikoloji'],
    'AYT Edebiyat': ['Fecr-i Ati'],
    'AYT Felsefe': ['MÖ 6-MS 2 Felsefe', 'MS 2-15 Felsefe'],
}

# Approximate ÖSYM question count per high-priority topic (used in alerts).
# Falls back to 2-3 if not listed.
TOPIC_EXAM_COUNT = {
    ('AYT Matematik', 'Türev'): '3-4',
    ('AYT Matematik', 'İntegral'): '3-4',
    ('AYT Matematik', 'Limit'): '2-3',
    ('AYT Matematik', 'Fonksiyonlar'): '2-3',
    ('TYT Matematik', 'Problemler'): '4-5',
    ('TYT Matematik', 'Fonksiyonlar'): '2-3',
    ('TYT Türkçe', 'Paragraf'): '15-20',
    ('TYT Geometri', 'Üçgende Açılar'): '2-3',
    ('TYT Fizik', 'Hareket'): '2-3',
    ('AYT Fizik', 'Elektrik Alan'): '2-3',
    ('AYT Kimya', 'Organik Kimya'): '3-4',
    ('AYT Biyoloji', 'Genden Proteine'): '2-3',
}

def topic_priority(course: str, topic: str) -> str:
    if topic in HIGH_PRIORITY_TOPICS.get(course, []):
        return 'Yüksek Öncelik'
    if topic in LOW_PRIORITY_TOPICS.get(course, []):
        return 'Düşük Öncelik'
    return 'Orta Öncelik'

# Leitner / spaced repetition — retention windows in days per stage
# Talimat gereği: 1 → 3 → 7 → 30 (stage 0..3), 4 doğru yanıt sonrası mastered.
LEITNER_INTERVALS = [1, 3, 7, 30]
LEITNER_MASTERED_STREAK = 3  # 3 kez üst üste doğru → mastered

# Legacy: initial-review interval hesabı için (Leitner öncesi sorular)
SR_INTERVALS = [1, 3, 7, 14, 30]

# ---------- Models ----------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class TokenOut(BaseModel):
    access_token: str
    token_type: str = 'bearer'

class UserOut(BaseModel):
    id: str
    email: str
    streak: int = 0
    last_completed_date: Optional[str] = None

class QuestionCreate(BaseModel):
    image_base64: str
    course: str
    topic: str
    reason: str
    publisher: Optional[str] = None
    difficulty: Optional[str] = None

class QuestionOut(BaseModel):
    id: str
    image_base64: str
    course: str
    topic: str
    reason: str
    status: str
    created_at: str
    next_review_date: str
    review_count: int
    is_expired: bool
    solution_note: Optional[str] = None
    solution_image_base64: Optional[str] = None
    publisher: Optional[str] = None
    difficulty: Optional[str] = None
    priority: str = 'Orta Öncelik'
    # Leitner
    leitner_stage: int = 0
    is_mastered: bool = False
    correct_streak: int = 0
    due_today: bool = False

class SolveIn(BaseModel):
    solution_note: Optional[str] = None
    solution_image_base64: Optional[str] = None

class TrialCreate(BaseModel):
    name: Optional[str] = None
    date: str  # YYYY-MM-DD
    tyt_net: Optional[float] = None
    ayt_net: Optional[float] = None
    kind: Optional[str] = 'Genel'  # 'Genel' | 'Branş'
    subject: Optional[str] = None  # only for Branş, e.g. 'TYT Matematik'
    # Branş denemesi ek alanlar (opsiyonel — Genel deneme için None kalabilir)
    exam_type: Optional[str] = None  # 'TYT' | 'AYT'
    correct: Optional[int] = None
    wrong: Optional[int] = None
    blank: Optional[int] = None
    duration_min: Optional[int] = None
    publisher: Optional[str] = None
    note: Optional[str] = None

class TrialOut(BaseModel):
    id: str
    name: str
    date: str
    tyt_net: float
    ayt_net: float
    kind: str = 'Genel'
    subject: Optional[str] = None
    created_at: str
    exam_type: Optional[str] = None
    correct: Optional[int] = None
    wrong: Optional[int] = None
    blank: Optional[int] = None
    duration_min: Optional[int] = None
    publisher: Optional[str] = None
    note: Optional[str] = None
    net: Optional[float] = None  # Branş net (D - Y/4)

class TaskItem(BaseModel):
    id: str  # deterministic id: course|topic
    course: str
    topic: str
    question_count: int
    status: str  # 'pending' | 'completed' | 'postponed'
    is_critical: bool  # true if includes expired questions
    priority: str = 'Orta Öncelik'

# ---------- Helpers ----------
def hash_password(p: str) -> str:
    # bcrypt truncates at 72 bytes
    return pwd_ctx.hash(p[:72])

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_ctx.verify(plain[:72], hashed)

def create_token(user_id: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(hours=ACCESS_TOKEN_HOURS)
    return jwt.encode({'sub': user_id, 'exp': exp}, JWT_SECRET, algorithm=JWT_ALG)

async def get_current_user(token: Optional[str] = Depends(oauth2_scheme)) -> Dict[str, Any]:
    if not token:
        raise HTTPException(401, 'Not authenticated')
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
        user_id = payload.get('sub')
    except Exception:
        raise HTTPException(401, 'Invalid token')
    user = await db.users.find_one({'id': user_id}, {'_id': 0})
    if not user:
        raise HTTPException(401, 'User not found')
    return user

def today_str() -> str:
    return datetime.now(timezone.utc).strftime('%Y-%m-%d')

def calc_next_review(created_at: datetime, review_count: int) -> datetime:
    idx = min(review_count, len(SR_INTERVALS) - 1)
    return created_at + timedelta(days=SR_INTERVALS[idx])

# ---------- Auth Routes ----------
@api_router.post('/auth/register', response_model=TokenOut)
async def register(body: RegisterIn):
    email = body.email.lower().strip()
    if len(body.password) < 6:
        raise HTTPException(400, 'Şifre en az 6 karakter olmalı')
    existing = await db.users.find_one({'email': email})
    if existing:
        raise HTTPException(409, 'Bu e-posta zaten kayıtlı')
    user_id = str(uuid.uuid4())
    doc = {
        'id': user_id,
        'email': email,
        'password_hash': hash_password(body.password),
        'streak': 0,
        'last_completed_date': None,
        'created_at': datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    return TokenOut(access_token=create_token(user_id))

@api_router.post('/auth/login', response_model=TokenOut)
async def login(body: LoginIn):
    email = body.email.lower().strip()
    user = await db.users.find_one({'email': email})
    if not user or not verify_password(body.password, user['password_hash']):
        raise HTTPException(401, 'E-posta veya şifre hatalı')
    return TokenOut(access_token=create_token(user['id']))

@api_router.get('/auth/me', response_model=UserOut)
async def me(user=Depends(get_current_user)):
    return UserOut(id=user['id'], email=user['email'], streak=user.get('streak', 0),
                   last_completed_date=user.get('last_completed_date'))

# ---------- Constants ----------
@api_router.get('/constants')
async def constants():
    # Build topic_priorities as nested map: {course: {topic: priority}}
    topic_priorities: Dict[str, Dict[str, str]] = {}
    for course, topics in YKS_COURSES.items():
        topic_priorities[course] = {t: topic_priority(course, t) for t in topics}
    return {
        'courses': YKS_COURSES,
        'reasons': ERROR_REASONS,
        'publishers': PUBLISHERS,
        'difficulties': DIFFICULTIES,
        'topic_priorities': topic_priorities,
    }

# ---------- Questions ----------
def _q_to_out(q: Dict[str, Any]) -> QuestionOut:
    next_review = datetime.fromisoformat(q['next_review_date'])
    now = datetime.now(timezone.utc)
    is_expired = q['status'] == 'pending' and now > next_review
    # Due today: next_review <= today+1day (00:00 sınırında değil, tam esnek yaklaşım)
    today_end = datetime.combine(now.date(), datetime.max.time(), tzinfo=timezone.utc)
    due_today = q['status'] == 'pending' and next_review <= today_end
    return QuestionOut(
        id=q['id'], image_base64=q['image_base64'], course=q['course'], topic=q['topic'],
        reason=q['reason'], status=q['status'], created_at=q['created_at'],
        next_review_date=q['next_review_date'], review_count=q.get('review_count', 0),
        is_expired=is_expired,
        solution_note=q.get('solution_note'),
        solution_image_base64=q.get('solution_image_base64'),
        publisher=q.get('publisher'),
        difficulty=q.get('difficulty'),
        priority=topic_priority(q['course'], q['topic']),
        leitner_stage=q.get('leitner_stage', 0),
        is_mastered=q.get('is_mastered', False),
        correct_streak=q.get('correct_streak', 0),
        due_today=due_today,
    )

@api_router.post('/questions', response_model=QuestionOut)
async def create_question(body: QuestionCreate, user=Depends(get_current_user)):
    if body.course not in YKS_COURSES:
        raise HTTPException(400, 'Geçersiz ders')
    if body.topic not in YKS_COURSES[body.course]:
        raise HTTPException(400, 'Geçersiz konu')
    if body.reason not in ERROR_REASONS:
        raise HTTPException(400, 'Geçersiz sebep')
    if body.publisher is not None and body.publisher not in PUBLISHERS:
        raise HTTPException(400, 'Geçersiz yayınevi')
    if body.difficulty is not None and body.difficulty not in DIFFICULTIES:
        raise HTTPException(400, 'Geçersiz zorluk seviyesi')
    now = datetime.now(timezone.utc)
    next_review = calc_next_review(now, 0)
    qid = str(uuid.uuid4())
    doc = {
        'id': qid,
        'user_id': user['id'],
        'image_base64': body.image_base64,
        'course': body.course,
        'topic': body.topic,
        'reason': body.reason,
        'status': 'pending',
        'created_at': now.isoformat(),
        'next_review_date': next_review.isoformat(),
        'review_count': 0,
        'publisher': body.publisher,
        'difficulty': body.difficulty,
        # Leitner
        'leitner_stage': 0,
        'is_mastered': False,
        'correct_streak': 0,
    }
    await db.questions.insert_one(doc)
    doc.pop('_id', None)
    return _q_to_out(doc)

@api_router.get('/questions', response_model=List[QuestionOut])
async def list_questions(user=Depends(get_current_user), status_filter: Optional[str] = None, due_today: Optional[bool] = None):
    q = {'user_id': user['id']}
    if status_filter in ('pending', 'solved'):
        q['status'] = status_filter
    if due_today:
        # Bugün ve öncesi için tekrar zamanı gelmiş bekleyen sorular
        now = datetime.now(timezone.utc)
        today_end = datetime.combine(now.date(), datetime.max.time(), tzinfo=timezone.utc)
        q['status'] = 'pending'
        q['next_review_date'] = {'$lte': today_end.isoformat()}
    docs = await db.questions.find(q, {'_id': 0}).sort('created_at', -1).to_list(1000)
    return [_q_to_out(d) for d in docs]

@api_router.post('/questions/{qid}/solve')
async def solve_question(qid: str, body: Optional[SolveIn] = None, user=Depends(get_current_user)):
    q = await db.questions.find_one({'id': qid, 'user_id': user['id']}, {'_id': 0})
    if not q:
        raise HTTPException(404, 'Soru bulunamadı')
    update: Dict[str, Any] = {'status': 'solved'}
    if body and body.solution_note is not None:
        update['solution_note'] = body.solution_note.strip() or None
    if body and body.solution_image_base64 is not None:
        update['solution_image_base64'] = body.solution_image_base64 or None
    await db.questions.update_one({'id': qid}, {'$set': update})
    q.update(update)
    return _q_to_out(q)

@api_router.post('/questions/{qid}/reschedule')
async def reschedule_question(qid: str, user=Depends(get_current_user)):
    q = await db.questions.find_one({'id': qid, 'user_id': user['id']}, {'_id': 0})
    if not q:
        raise HTTPException(404, 'Soru bulunamadı')
    rc = q.get('review_count', 0) + 1
    now = datetime.now(timezone.utc)
    next_review = calc_next_review(now, rc)
    await db.questions.update_one({'id': qid}, {'$set': {
        'review_count': rc, 'next_review_date': next_review.isoformat()
    }})
    q['review_count'] = rc
    q['next_review_date'] = next_review.isoformat()
    return _q_to_out(q)

# ---------- Leitner: doğru/yanlış cevap işleme ----------
class AnswerIn(BaseModel):
    correct: bool

@api_router.post('/questions/{qid}/answer', response_model=QuestionOut)
async def answer_question(qid: str, body: AnswerIn, user=Depends(get_current_user)):
    """Leitner spaced repetition — Kör Test veya normal cevaplama:
    - correct=True: stage++, correct_streak++, LEITNER_MASTERED_STREAK sonrası is_mastered=True
    - correct=False: stage=0, correct_streak=0
    Yeni next_review_date = now + LEITNER_INTERVALS[stage] gün."""
    q = await db.questions.find_one({'id': qid, 'user_id': user['id']}, {'_id': 0})
    if not q:
        raise HTTPException(404, 'Soru bulunamadı')

    stage = int(q.get('leitner_stage', 0))
    streak = int(q.get('correct_streak', 0))
    mastered = bool(q.get('is_mastered', False))

    if body.correct:
        stage = min(stage + 1, len(LEITNER_INTERVALS) - 1)
        streak += 1
        if streak >= LEITNER_MASTERED_STREAK:
            mastered = True
    else:
        stage = 0
        streak = 0
        mastered = False

    now = datetime.now(timezone.utc)
    interval_days = LEITNER_INTERVALS[stage]
    next_review = now + timedelta(days=interval_days)

    # Mastered olan sorular otomatik solved sayılır; aksi halde bekleyen
    new_status = 'solved' if mastered else 'pending'

    update = {
        'leitner_stage': stage,
        'correct_streak': streak,
        'is_mastered': mastered,
        'next_review_date': next_review.isoformat(),
        'review_count': int(q.get('review_count', 0)) + 1,
        'status': new_status,
    }
    await db.questions.update_one({'id': qid}, {'$set': update})
    q.update(update)
    return _q_to_out(q)

# ---------- AI Benzer Soru Üretici ----------
@api_router.post('/questions/{qid}/generate-similar')
async def generate_similar(qid: str, user=Depends(get_current_user)):
    """Verilen sorunun ders/konu/hata sebebi bilgisiyle 3 benzer test sorusu üret."""
    q = await db.questions.find_one({'id': qid, 'user_id': user['id']}, {'_id': 0})
    if not q:
        raise HTTPException(404, 'Soru bulunamadı')
    if not _LLM_AVAILABLE:
        raise HTTPException(503, 'AI servisi yapılandırılmamış.')

    difficulty = q.get('difficulty') or 'Orta'
    system_msg = (
        "Sen deneyimli bir Türk YKS soru yazarısın. Sadece Türkçe yanıt ver. "
        "Uydurma ÖSYM yılları veya sahte istatistik verme. Yanıtı SADECE geçerli JSON döndür."
    )
    prompt = (
        f"Aşağıdaki YKS konusunda 3 benzer test sorusu üret. Rakamlar/kurgu/mantık değişebilir.\n"
        f"Ders: {q['course']}\nKonu: {q['topic']}\nHata Sebebi: {q['reason']}\nZorluk: {difficulty}\n\n"
        f"Yanıt tam olarak şu JSON yapısında olsun (başka metin yazma):\n"
        "{\n"
        '  "questions": [\n'
        '    {"question": "Soru metni 1", "choices": ["A) ...","B) ...","C) ...","D) ...","E) ..."], "answer": "A", "explanation": "1 cümlelik çözüm ipucu"},\n'
        '    {"question": "Soru metni 2", "choices": ["A) ...","B) ...","C) ...","D) ...","E) ..."], "answer": "B", "explanation": "..."},\n'
        '    {"question": "Soru metni 3", "choices": ["A) ...","B) ...","C) ...","D) ...","E) ..."], "answer": "C", "explanation": "..."}\n'
        '  ]\n'
        "}"
    )
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"similar-{qid}",
            system_message=system_msg,
        ).with_model("openai", "gpt-4o-mini")
        resp = await chat.send_message(UserMessage(text=prompt))
        text = str(resp).strip()
    except Exception as e:
        logger.exception('AI similar generation failed')
        raise HTTPException(502, f'AI çağrısı başarısız: {str(e)[:120]}')

    import json as _json
    parsed = None
    try:
        i, j = text.find('{'), text.rfind('}')
        if i != -1 and j != -1:
            parsed = _json.loads(text[i:j + 1])
    except Exception:
        parsed = None

    if not parsed or not isinstance(parsed.get('questions'), list):
        return {'questions': [], 'raw': text}

    # Normalize: en fazla 3 soru
    questions = []
    for it in parsed['questions'][:3]:
        if not isinstance(it, dict):
            continue
        questions.append({
            'question': str(it.get('question', ''))[:800],
            'choices': [str(c)[:120] for c in (it.get('choices') or [])][:5],
            'answer': str(it.get('answer', ''))[:4],
            'explanation': str(it.get('explanation', ''))[:400],
        })
    return {'questions': questions, 'raw': None}

@api_router.delete('/questions/{qid}')
async def delete_question(qid: str, user=Depends(get_current_user)):
    res = await db.questions.delete_one({'id': qid, 'user_id': user['id']})
    if res.deleted_count == 0:
        raise HTTPException(404, 'Soru bulunamadı')
    return {'ok': True}

# ---------- Daily Tasks ----------
async def _get_or_create_today_tasks(user_id: str) -> List[Dict[str, Any]]:
    today = today_str()
    log = await db.task_logs.find_one({'user_id': user_id, 'date': today}, {'_id': 0})
    if log:
        return log['tasks']

    # Generate tasks: group pending questions by course+topic
    pending = await db.questions.find({'user_id': user_id, 'status': 'pending'}, {'_id': 0}).to_list(2000)
    groups: Dict[str, Dict[str, Any]] = {}
    now = datetime.now(timezone.utc)
    for q in pending:
        key = f"{q['course']}|{q['topic']}"
        if key not in groups:
            groups[key] = {'id': key, 'course': q['course'], 'topic': q['topic'],
                           'question_count': 0, 'status': 'pending', 'is_critical': False}
        groups[key]['question_count'] += 1
        nr = datetime.fromisoformat(q['next_review_date'])
        if now > nr:
            groups[key]['is_critical'] = True

    tasks = sorted(groups.values(), key=lambda t: (not t['is_critical'], -t['question_count']))
    # limit to top 8 tasks
    tasks = tasks[:8]
    await db.task_logs.insert_one({'user_id': user_id, 'date': today, 'tasks': tasks,
                                    'created_at': datetime.now(timezone.utc).isoformat()})
    return tasks

@api_router.get('/tasks/today', response_model=List[TaskItem])
async def get_today_tasks(user=Depends(get_current_user)):
    tasks = await _get_or_create_today_tasks(user['id'])
    return [TaskItem(**t) for t in tasks]

@api_router.post('/tasks/{task_id}/action')
async def task_action(task_id: str, action: str, user=Depends(get_current_user)):
    if action not in ('complete', 'postpone'):
        raise HTTPException(400, 'Geçersiz aksiyon')
    today = today_str()
    log = await db.task_logs.find_one({'user_id': user['id'], 'date': today}, {'_id': 0})
    if not log:
        raise HTTPException(404, 'Bugünün görev listesi yok')
    updated = False
    for t in log['tasks']:
        if t['id'] == task_id:
            t['status'] = 'completed' if action == 'complete' else 'postponed'
            updated = True
            break
    if not updated:
        raise HTTPException(404, 'Görev bulunamadı')
    await db.task_logs.update_one({'user_id': user['id'], 'date': today}, {'$set': {'tasks': log['tasks']}})

    # If action is complete, mark related pending questions as solved
    if action == 'complete':
        task = next(t for t in log['tasks'] if t['id'] == task_id)
        await db.questions.update_many(
            {'user_id': user['id'], 'status': 'pending', 'course': task['course'], 'topic': task['topic']},
            {'$set': {'status': 'solved'}}
        )

    # Update streak: if all tasks are actioned (completed/postponed) and at least one completed today
    all_done = all(t['status'] in ('completed', 'postponed') for t in log['tasks'])
    any_completed = any(t['status'] == 'completed' for t in log['tasks'])
    if all_done and any_completed:
        user_doc = await db.users.find_one({'id': user['id']}, {'_id': 0})
        last = user_doc.get('last_completed_date')
        streak = user_doc.get('streak', 0)
        if last != today:
            yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).strftime('%Y-%m-%d')
            streak = streak + 1 if last == yesterday else 1
            await db.users.update_one({'id': user['id']}, {'$set': {
                'streak': streak, 'last_completed_date': today
            }})
    return {'ok': True, 'tasks': log['tasks']}

@api_router.get('/critical-questions', response_model=List[QuestionOut])
async def critical_questions(user=Depends(get_current_user)):
    """Return pending questions whose retention period expired."""
    now = datetime.now(timezone.utc).isoformat()
    docs = await db.questions.find({
        'user_id': user['id'], 'status': 'pending',
        'next_review_date': {'$lt': now}
    }, {'_id': 0}).sort('next_review_date', 1).to_list(200)
    return [_q_to_out(d) for d in docs]

# ---------- Analytics ----------
@api_router.get('/analytics/summary')
async def analytics_summary(user=Depends(get_current_user)):
    all_q = await db.questions.find({'user_id': user['id']}, {'_id': 0}).to_list(5000)
    total = len(all_q)
    solved = sum(1 for q in all_q if q['status'] == 'solved')
    pending = total - solved

    # Root cause: reason percentages
    reason_counts: Dict[str, int] = {r: 0 for r in ERROR_REASONS}
    for q in all_q:
        reason_counts[q['reason']] = reason_counts.get(q['reason'], 0) + 1
    root_cause = []
    for r in ERROR_REASONS:
        c = reason_counts.get(r, 0)
        pct = (c / total * 100) if total > 0 else 0
        root_cause.append({'reason': r, 'count': c, 'percentage': round(pct, 1)})

    # Topic alarm: >3 errors in last 14 days
    cutoff = (datetime.now(timezone.utc) - timedelta(days=14)).isoformat()
    topic_counts: Dict[str, Dict[str, Any]] = {}
    for q in all_q:
        if q['created_at'] >= cutoff:
            key = f"{q['course']}|{q['topic']}"
            if key not in topic_counts:
                topic_counts[key] = {'course': q['course'], 'topic': q['topic'], 'count': 0}
            topic_counts[key]['count'] += 1
    topic_alarms = sorted([t for t in topic_counts.values() if t['count'] > 3],
                          key=lambda x: -x['count'])

    # Predicted YKS score: base 200 + solved_ratio * 300 (max 500)
    if total == 0:
        predicted_score = 350  # baseline
    else:
        solved_ratio = solved / total
        predicted_score = round(200 + solved_ratio * 300)

    # Course-wise breakdown
    course_stats: Dict[str, Dict[str, int]] = {}
    for q in all_q:
        c = q['course']
        if c not in course_stats:
            course_stats[c] = {'total': 0, 'solved': 0}
        course_stats[c]['total'] += 1
        if q['status'] == 'solved':
            course_stats[c]['solved'] += 1
    course_breakdown = [{'course': c, 'total': s['total'], 'solved': s['solved']}
                        for c, s in sorted(course_stats.items(), key=lambda x: -x[1]['total'])]

    # Publisher breakdown (skip nulls)
    pub_counts: Dict[str, int] = {}
    for q in all_q:
        p = q.get('publisher')
        if p:
            pub_counts[p] = pub_counts.get(p, 0) + 1
    publisher_breakdown = [{'publisher': p, 'count': c}
                           for p, c in sorted(pub_counts.items(), key=lambda x: -x[1])]

    # Difficulty breakdown
    diff_counts: Dict[str, int] = {d: 0 for d in DIFFICULTIES}
    for q in all_q:
        d = q.get('difficulty')
        if d in diff_counts:
            diff_counts[d] += 1
    total_with_diff = sum(diff_counts.values())
    difficulty_breakdown = [
        {'difficulty': d, 'count': diff_counts[d],
         'percentage': round(diff_counts[d] / total_with_diff * 100, 1) if total_with_diff else 0}
        for d in DIFFICULTIES
    ]

    # High priority topic alerts (>= 2 errors on Yüksek Öncelik topic)
    hp_map: Dict[str, Dict[str, Any]] = {}
    for q in all_q:
        if topic_priority(q['course'], q['topic']) != 'Yüksek Öncelik':
            continue
        key = f"{q['course']}|{q['topic']}"
        if key not in hp_map:
            hp_map[key] = {'course': q['course'], 'topic': q['topic'], 'count': 0,
                           'exam_count': TOPIC_EXAM_COUNT.get((q['course'], q['topic']), '2-3')}
        hp_map[key]['count'] += 1
    high_priority_alerts = sorted([h for h in hp_map.values() if h['count'] >= 2],
                                   key=lambda x: -x['count'])

    return {
        'total_questions': total,
        'solved': solved,
        'pending': pending,
        'root_cause': root_cause,
        'topic_alarms': topic_alarms,
        'predicted_score': predicted_score,
        'course_breakdown': course_breakdown,
        'publisher_breakdown': publisher_breakdown,
        'difficulty_breakdown': difficulty_breakdown,
        'high_priority_alerts': high_priority_alerts,
    }

# ---------- Trials (Deneme) ----------
@api_router.post('/trials', response_model=TrialOut)
async def create_trial(body: TrialCreate, user=Depends(get_current_user)):
    try:
        datetime.strptime(body.date, '%Y-%m-%d')
    except Exception:
        raise HTTPException(400, 'Tarih formatı geçersiz (YYYY-MM-DD)')
    kind = (body.kind or 'Genel').strip()
    if kind not in ('Genel', 'Branş'):
        raise HTTPException(400, 'Geçersiz deneme tipi')

    subject = None
    exam_type = (body.exam_type or '').strip() or None
    net_val: Optional[float] = None
    correct = body.correct
    wrong = body.wrong
    blank = body.blank
    duration_min = body.duration_min
    publisher = (body.publisher or None) if body.publisher else None
    note = (body.note or None) if body.note else None

    if kind == 'Branş':
        if not body.subject or body.subject not in YKS_COURSES:
            raise HTTPException(400, 'Branş denemesi için geçerli ders gerekli')
        subject = body.subject
        # exam_type: prefer body value, else infer from subject prefix
        if not exam_type:
            exam_type = 'TYT' if subject.startswith('TYT ') else ('AYT' if subject.startswith('AYT ') else None)
        if exam_type not in ('TYT', 'AYT'):
            raise HTTPException(400, 'Sınav türü TYT veya AYT olmalı')
        # Course/examType tutarlılığı
        if not subject.startswith(f'{exam_type} '):
            raise HTTPException(400, f'{exam_type} için geçerli ders seçin')
        # Doğru/Yanlış zorunlu (Boş opsiyonel)
        if correct is None or wrong is None:
            raise HTTPException(400, 'Branş denemesi için Doğru ve Yanlış sayısı zorunlu')
        if correct < 0 or wrong < 0 or (blank is not None and blank < 0):
            raise HTTPException(400, 'Sayısal değerler negatif olamaz')
        # Net = D - Y/4
        net_val = round(float(correct) - float(wrong) / 4.0, 2)
        # Kolaylık için özet olarak tyt_net/ayt_net alanlarına da yansıt (grafiklerde kullanılıyor)
        tyt_net = float(net_val) if exam_type == 'TYT' else 0.0
        ayt_net = float(net_val) if exam_type == 'AYT' else 0.0
        # İsim yoksa otomatik üret
        trial_name = (body.name or '').strip() or f'{subject} Branş Denemesi'
    else:
        # Genel deneme — geri uyumluluk
        if not (body.name or '').strip():
            raise HTTPException(400, 'Deneme adı gerekli')
        if body.tyt_net is None or body.ayt_net is None:
            raise HTTPException(400, 'Genel deneme için TYT ve AYT net gerekli')
        tyt_net = float(body.tyt_net)
        ayt_net = float(body.ayt_net)
        trial_name = body.name.strip()

    tid = str(uuid.uuid4())
    doc = {
        'id': tid, 'user_id': user['id'],
        'name': trial_name,
        'date': body.date,
        'tyt_net': tyt_net,
        'ayt_net': ayt_net,
        'kind': kind,
        'subject': subject,
        'exam_type': exam_type,
        'correct': correct,
        'wrong': wrong,
        'blank': blank,
        'duration_min': duration_min,
        'publisher': publisher,
        'note': note,
        'net': net_val,
        'created_at': datetime.now(timezone.utc).isoformat(),
    }
    await db.trials.insert_one(doc)
    doc.pop('_id', None)
    return TrialOut(**{k: doc.get(k) for k in TrialOut.model_fields.keys()})

@api_router.get('/trials', response_model=List[TrialOut])
async def list_trials(user=Depends(get_current_user)):
    docs = await db.trials.find({'user_id': user['id']}, {'_id': 0}).sort('date', 1).to_list(500)
    out: List[TrialOut] = []
    for d in docs:
        # Legacy dokümanlarda net alanı yoksa branş denemesi için hesapla
        net_val = d.get('net')
        if net_val is None and d.get('kind') == 'Branş' and d.get('correct') is not None and d.get('wrong') is not None:
            net_val = round(float(d['correct']) - float(d['wrong']) / 4.0, 2)
        out.append(TrialOut(
            id=d['id'], name=d.get('name', 'Deneme'), date=d['date'],
            tyt_net=d.get('tyt_net', 0.0), ayt_net=d.get('ayt_net', 0.0),
            kind=d.get('kind', 'Genel'), subject=d.get('subject'),
            created_at=d.get('created_at', datetime.now(timezone.utc).isoformat()),
            exam_type=d.get('exam_type'),
            correct=d.get('correct'), wrong=d.get('wrong'),
            blank=d.get('blank'), duration_min=d.get('duration_min'),
            publisher=d.get('publisher'), note=d.get('note'),
            net=net_val,
        ))
    return out

@api_router.delete('/trials/{tid}')
async def delete_trial(tid: str, user=Depends(get_current_user)):
    res = await db.trials.delete_one({'id': tid, 'user_id': user['id']})
    if res.deleted_count == 0:
        raise HTTPException(404, 'Deneme bulunamadı')
    return {'ok': True}

@api_router.get('/trials/branch-stats')
async def branch_trial_stats(user=Depends(get_current_user)):
    """Branş denemesi ders bazlı analitik: son/en iyi/ortalama net, trend, gelişim %,
    en başarılı/en zayıf ders, toplam sayı. Yalnızca kind='Branş' kayıtları."""
    docs = await db.trials.find(
        {'user_id': user['id'], 'kind': 'Branş'}, {'_id': 0}
    ).sort('date', 1).to_list(1000)

    # Legacy uyumluluk: net alanı yoksa hesapla
    for d in docs:
        if d.get('net') is None and d.get('correct') is not None and d.get('wrong') is not None:
            d['net'] = round(float(d['correct']) - float(d['wrong']) / 4.0, 2)

    total = len(docs)
    if total == 0:
        return {
            'total': 0, 'average_net': 0.0, 'best_subject': None,
            'weakest_subject': None, 'improvement_pct': 0.0,
            'per_subject': [], 'recent': [],
        }

    # Per-subject aggregation
    by_subject: Dict[str, List[Dict[str, Any]]] = {}
    for d in docs:
        subj = d.get('subject') or 'Belirtilmemiş'
        by_subject.setdefault(subj, []).append(d)

    per_subject = []
    for subj, items in by_subject.items():
        nets = [float(x.get('net') or 0.0) for x in items]
        last_net = float(items[-1].get('net') or 0.0)
        best_net = max(nets)
        avg_net = round(sum(nets) / len(nets), 2)
        # Gelişim %: (son - ilk) / max(|ilk|, 1) * 100
        first_net = float(items[0].get('net') or 0.0)
        improvement = round(((last_net - first_net) / max(abs(first_net), 1.0)) * 100.0, 1) if len(items) > 1 else 0.0
        per_subject.append({
            'subject': subj,
            'count': len(items),
            'last_net': round(last_net, 2),
            'best_net': round(best_net, 2),
            'average_net': avg_net,
            'improvement_pct': improvement,
            'trend': [{'date': x['date'], 'net': round(float(x.get('net') or 0.0), 2)} for x in items[-10:]],
            'exam_type': items[-1].get('exam_type'),
        })
    per_subject.sort(key=lambda x: -x['average_net'])

    all_nets = [float(d.get('net') or 0.0) for d in docs]
    average_net = round(sum(all_nets) / total, 2)
    best_subject = per_subject[0] if per_subject else None
    weakest_subject = per_subject[-1] if per_subject else None

    # Genel gelişim %: ilk ve son branş denemesi netleri arası
    first_all = float(docs[0].get('net') or 0.0)
    last_all = float(docs[-1].get('net') or 0.0)
    improvement_pct = round(((last_all - first_all) / max(abs(first_all), 1.0)) * 100.0, 1) if total > 1 else 0.0

    recent = [{
        'id': d['id'], 'subject': d.get('subject'), 'exam_type': d.get('exam_type'),
        'date': d['date'], 'net': round(float(d.get('net') or 0.0), 2),
        'correct': d.get('correct'), 'wrong': d.get('wrong'), 'blank': d.get('blank'),
        'duration_min': d.get('duration_min'), 'publisher': d.get('publisher'),
    } for d in docs[-10:][::-1]]

    return {
        'total': total,
        'average_net': average_net,
        'best_subject': {'subject': best_subject['subject'], 'average_net': best_subject['average_net']} if best_subject else None,
        'weakest_subject': {'subject': weakest_subject['subject'], 'average_net': weakest_subject['average_net']} if weakest_subject else None,
        'improvement_pct': improvement_pct,
        'per_subject': per_subject,
        'recent': recent,
    }

# ---------- Daily Missions (AI-lite: top 3 curated targets) ----------
@api_router.get('/missions/today')
async def daily_missions(user=Depends(get_current_user)):
    """Return up to 3 smart daily missions. Reuses today's task_log so
    actions still work via the existing /tasks/{id}/action endpoint."""
    tasks = await _get_or_create_today_tasks(user['id'])
    if not tasks:
        return {'missions': [], 'message': 'Görev oluşturmak için yeni sorular yükleyin.'}
    # Filter out already-actioned tasks and pick top 3 by (critical, high-priority, count)
    open_tasks = [t for t in tasks if t.get('status') == 'pending']
    prio_rank = {'Yüksek Öncelik': 0, 'Orta Öncelik': 1, 'Düşük Öncelik': 2}
    ranked = sorted(open_tasks,
                    key=lambda t: (not t.get('is_critical'), prio_rank.get(t.get('priority', 'Orta Öncelik'), 1), -t.get('question_count', 0)))
    missions = ranked[:3]
    return {'missions': missions, 'message': None}

# ---------- Weekly Mini-Quiz ----------
@api_router.get('/weekly-quiz')
async def weekly_quiz(user=Depends(get_current_user)):
    """Pick up to 10 unsolved or expired questions for a quick re-attempt quiz.
    Preference order: expired first, then oldest pending."""
    docs = await db.questions.find(
        {'user_id': user['id'], 'status': 'pending'}, {'_id': 0}
    ).to_list(1000)
    now_iso = datetime.now(timezone.utc).isoformat()
    for d in docs:
        d['_expired'] = d.get('next_review_date', '') < now_iso
    docs.sort(key=lambda x: (not x['_expired'], x.get('created_at', '')))
    picked = docs[:10]
    return {'quiz': [_q_to_out(d).model_dump() for d in picked], 'total_pending': len(docs)}

# ---------- Chronic Risk Analysis ----------
@api_router.get('/analytics/chronic-risks')
async def chronic_risks(user=Depends(get_current_user)):
    all_q = await db.questions.find({'user_id': user['id']}, {'_id': 0}).to_list(5000)
    counts: Dict[str, Dict[str, Any]] = {}
    for q in all_q:
        key = f"{q['course']}|{q['topic']}"
        if key not in counts:
            counts[key] = {'course': q['course'], 'topic': q['topic'],
                           'total': 0, 'pending': 0, 'priority': topic_priority(q['course'], q['topic'])}
        counts[key]['total'] += 1
        if q['status'] == 'pending':
            counts[key]['pending'] += 1
    items = []
    for v in counts.values():
        if v['total'] >= 3:
            tag = 'Kronik Risk'
            advice = 'Bu konuyu sıfırdan çalışmalısın.'
        elif v['total'] == 1:
            tag = 'Tekrar Gerekli'
            advice = 'Bir kez daha çözerek pekiştir.'
        else:
            tag = 'Tekrar Gerekli'
            advice = 'Aynı konuda 2 hata — tekrar çalış.'
        items.append({**v, 'tag': tag, 'advice': advice})
    # Sort: chronic first, then pending count desc, then total desc
    items.sort(key=lambda x: (x['tag'] != 'Kronik Risk', -x['pending'], -x['total']))
    return {'items': items[:30]}

# ---------- Publisher Analiz ----------
@api_router.get('/analytics/publisher-stats')
async def publisher_stats(user=Depends(get_current_user)):
    """Yayın bazlı hata analizi: toplam hata, çözülen, başarı yüzdesi.
    Sadece publisher değeri tanımlı sorular baz alınır."""
    all_q = await db.questions.find({'user_id': user['id']}, {'_id': 0}).to_list(5000)
    by_pub: Dict[str, Dict[str, int]] = {}
    total_with_pub = 0
    for q in all_q:
        p = q.get('publisher')
        if not p:
            continue
        total_with_pub += 1
        if p not in by_pub:
            by_pub[p] = {'total': 0, 'solved': 0}
        by_pub[p]['total'] += 1
        if q.get('status') == 'solved' or q.get('is_mastered'):
            by_pub[p]['solved'] += 1

    items = []
    for pub, s in by_pub.items():
        pct_of_all = round(s['total'] / total_with_pub * 100.0, 1) if total_with_pub else 0.0
        success = round(s['solved'] / s['total'] * 100.0, 1) if s['total'] else 0.0
        items.append({
            'publisher': pub,
            'total': s['total'],
            'solved': s['solved'],
            'error_share_pct': pct_of_all,  # Bu yayının toplam hatalar içindeki payı
            'success_pct': success,  # Bu yayında çözülenlerin oranı
        })
    # Hata payına göre azalan
    items.sort(key=lambda x: -x['total'])
    return {'items': items, 'total_questions_with_publisher': total_with_pub}

# ---------- Konu Isı Haritası ----------
@api_router.get('/analytics/topic-heatmap')
async def topic_heatmap(user=Depends(get_current_user)):
    """Ders/konu bazlı hata yoğunluğu. Frontend'de heatmap renklendirme için
    her hücreye 0..1 aralığında intensity döner (max hata sayısına göre normalize)."""
    all_q = await db.questions.find({'user_id': user['id']}, {'_id': 0}).to_list(5000)
    # {course: {topic: {'total': n, 'pending': n}}}
    grid: Dict[str, Dict[str, Dict[str, int]]] = {}
    for q in all_q:
        c = q['course']
        t = q['topic']
        grid.setdefault(c, {}).setdefault(t, {'total': 0, 'pending': 0})
        grid[c][t]['total'] += 1
        if q.get('status') == 'pending':
            grid[c][t]['pending'] += 1

    # Global max for normalization
    max_total = max((v['total'] for course in grid.values() for v in course.values()), default=0)

    courses_out = []
    for course, topics in grid.items():
        topics_out = []
        for topic, counts in topics.items():
            intensity = round(counts['total'] / max_total, 3) if max_total else 0.0
            # Zone: 0=green, low=yellow, mid=orange, high=red
            if intensity == 0:
                zone = 'none'
            elif intensity < 0.34:
                zone = 'low'
            elif intensity < 0.67:
                zone = 'mid'
            else:
                zone = 'high'
            topics_out.append({
                'topic': topic,
                'total': counts['total'],
                'pending': counts['pending'],
                'intensity': intensity,
                'zone': zone,
                'priority': topic_priority(course, topic),
            })
        topics_out.sort(key=lambda x: -x['total'])
        courses_out.append({
            'course': course,
            'total_errors': sum(t['total'] for t in topics_out),
            'topics': topics_out,
        })
    courses_out.sort(key=lambda x: -x['total_errors'])
    return {'courses': courses_out, 'max_total': max_total}

# ---------- AI Tutor for a specific question ----------
class TutorReveal(BaseModel):
    reveal_solution: bool = False

@api_router.post('/ai-tutor/{qid}')
async def ai_tutor(qid: str, body: Optional[TutorReveal] = None, user=Depends(get_current_user)):
    q = await db.questions.find_one({'id': qid, 'user_id': user['id']}, {'_id': 0})
    if not q:
        raise HTTPException(404, 'Soru bulunamadı')
    if not _LLM_AVAILABLE:
        raise HTTPException(503, 'AI servisi yapılandırılmamış. Lütfen daha sonra tekrar deneyin.')

    reveal = bool(body and body.reveal_solution)
    priority = topic_priority(q['course'], q['topic'])
    difficulty = q.get('difficulty') or 'Belirtilmemiş'
    reason = q['reason']

    system_msg = (
        "Sen deneyimli bir Türk YKS koçu ve konu uzmanısın. Sadece Türkçe yanıt ver. "
        "Uydurma ÖSYM yılları veya sahte tarihi bilgi verme; emin değilsen açıkça belirt. "
        "Yanıtı ASLA markdown başlığı olmadan, kısa ve öz tut."
    )

    if reveal:
        prompt = (
            f"Öğrenci şu soruda hata yapmış:\n"
            f"Ders: {q['course']}\nKonu: {q['topic']}\nHata sebebi: {reason}\nZorluk: {difficulty}\n\n"
            f"Görevin: Konunun temel çözüm adımlarını Türkçe olarak 4-6 numaralı adımda tam olarak açıkla. "
            f"Konuya özgü uyarıları da ekle. Uydurma bilgi verme; yalnızca genel konu bilgisiyle konuş."
        )
    else:
        prompt = (
            f"Öğrenci şu soruda hata yapmış:\n"
            f"Ders: {q['course']}\nKonu: {q['topic']}\nHata sebebi: {reason}\nZorluk: {difficulty}\n"
            f"ÖSYM Konu Önceliği: {priority}\n\n"
            f"Aşağıdaki YAPI ile yalnızca geçerli JSON döndür (başka metin yazma):\n"
            "{\n"
            '  "exam_similarity_stars": <1-5 arası tam sayı — YKS soru tipine benzerlik>,\n'
            '  "confidence": "Yüksek" | "Orta" | "Düşük",\n'
            '  "concept_importance": "Konunun ÖSYM açısından önemi — 1-2 cümle, uydurma yıl/istatistik yok",\n'
            '  "typical_trap": "Bu konuda ÖSYM\'nin sık kurduğu tuzak — 1 cümle",\n'
            '  "strategic_hint": "Çözüme başlarken atılacak stratejik ilk adım — 1 cümle",\n'
            '  "socratic_steps": ["Kendine sormalık soru 1", "Soru 2", "Soru 3"]\n'
            "}"
        )

    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"tutor-{qid}",
            system_message=system_msg,
        ).with_model("openai", "gpt-4o-mini")
        resp = await chat.send_message(UserMessage(text=prompt))
        text = str(resp).strip()
    except Exception as e:
        logger.exception('AI tutor call failed')
        raise HTTPException(502, f'AI çağrısı başarısız: {str(e)[:120]}')

    if reveal:
        return {'mode': 'solution', 'text': text}

    # Try to parse JSON payload; if not JSON, return raw text.
    import json as _json
    parsed = None
    try:
        # find first '{' and last '}' to extract JSON
        i, j = text.find('{'), text.rfind('}')
        if i != -1 and j != -1:
            parsed = _json.loads(text[i:j + 1])
    except Exception:
        parsed = None

    if not parsed:
        return {'mode': 'analysis', 'raw': text, 'parsed': None}

    # Clamp stars
    try:
        parsed['exam_similarity_stars'] = max(1, min(5, int(parsed.get('exam_similarity_stars', 3))))
    except Exception:
        parsed['exam_similarity_stars'] = 3

    return {'mode': 'analysis', 'parsed': parsed, 'raw': text}

# ---------- Health ----------
@api_router.get('/')
async def root():
    return {'ok': True, 'app': 'YKS Akıllı Hata Defteri'}

app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=['*'],
    allow_methods=['*'],
    allow_headers=['*'],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

@app.on_event('shutdown')
async def shutdown_db_client():
    client.close()

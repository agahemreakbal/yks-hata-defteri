import { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, RefreshControl, ActivityIndicator, Image, Modal, TextInput, KeyboardAvoidingView, Platform, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { theme } from '@/src/lib/theme';
import { api } from '@/src/lib/api';

type Q = { id: string; image_base64: string; course: string; topic: string; reason: string; status: string; is_expired: boolean; created_at: string; solution_note?: string | null; solution_image_base64?: string | null; publisher?: string | null; difficulty?: string | null; priority?: string; leitner_stage?: number; is_mastered?: boolean; correct_streak?: number; due_today?: boolean };

const REASON_COLORS: Record<string, string> = {
  'Bilgi Eksikliği': '#F59E0B',
  'İşlem Hatası': '#EF4444',
  'Süre Yetmedi': '#8B5CF6',
  'Dikkatsizlik': '#10B981',
};

export const PRIORITY_COLORS: Record<string, string> = {
  'Yüksek Öncelik': '#EF4444',
  'Orta Öncelik': '#F59E0B',
  'Düşük Öncelik': '#71717A',
};

export const DIFFICULTY_COLORS: Record<string, string> = {
  'Kolay': '#10B981',
  'Orta': '#F59E0B',
  'Zor': '#EF4444',
};

export default function HavuzScreen() {
  const [questions, setQuestions] = useState<Q[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [detail, setDetail] = useState<Q | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Q | null>(null);
  const [solveTarget, setSolveTarget] = useState<Q | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending' | 'solved' | 'expired' | 'due_today'>('all');

  const load = useCallback(async () => {
    try {
      const q = await api.listQuestions();
      setQuestions(q);
    } catch (e) { console.log(e); }
  }, []);

  useEffect(() => { (async () => { await load(); setLoading(false); })(); }, [load]);

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const filtered = questions.filter(q => {
    if (filter === 'all') return true;
    if (filter === 'pending') return q.status === 'pending';
    if (filter === 'solved') return q.status === 'solved';
    if (filter === 'expired') return q.is_expired;
    if (filter === 'due_today') return q.due_today;
    return true;
  });

  const solveOne = async (id: string, payload?: { solution_note?: string; solution_image_base64?: string }) => {
    try {
      await api.solveQuestion(id, payload);
      setSolveTarget(null);
      setDetail(null);
      await load();
    } catch (e) { console.log(e); }
  };

  const deleteOne = async (id: string) => {
    setDeleting(true);
    try {
      await api.deleteQuestion(id);
      setConfirmDelete(null);
      setDetail(null);
      await load();
    } catch (e) { console.log(e); }
    finally { setDeleting(false); }
  };

  if (loading) {
    return <SafeAreaView style={s.root}><View style={s.center}><ActivityIndicator size="large" color={theme.colors.brand} /></View></SafeAreaView>;
  }

  const chips = [
    { key: 'all', label: 'TÜMÜ', count: questions.length },
    { key: 'due_today', label: 'BUGÜN TEKRAR', count: questions.filter(q => q.due_today).length },
    { key: 'pending', label: 'BEKLEYEN', count: questions.filter(q => q.status === 'pending').length },
    { key: 'expired', label: 'SÜRESİ GEÇEN', count: questions.filter(q => q.is_expired).length },
    { key: 'solved', label: 'ÇÖZÜLDÜ', count: questions.filter(q => q.status === 'solved').length },
  ];

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.hLabel}>SORU HAVUZU</Text>
          <Text style={s.hTitle}>{questions.length} Soru</Text>
        </View>
        <Pressable testID="add-question-btn" style={s.addBtn} onPress={() => setShowAdd(true)}>
          <Ionicons name="add" size={22} color={theme.colors.onBrand} />
          <Text style={s.addBtnText}>YENİ</Text>
        </Pressable>
      </View>

      {/* Filter chips */}
      <View style={s.chipRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {chips.map(c => {
            const active = filter === c.key;
            return (
              <Pressable
                key={c.key}
                testID={`filter-${c.key}`}
                onPress={() => setFilter(c.key as any)}
                style={[s.chip, active && s.chipActive]}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>{c.label} · {c.count}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {filtered.length === 0 ? (
        <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.brand} />} contentContainerStyle={s.emptyWrap}>
          <View style={s.emptyBox}>
            <Ionicons name="images-outline" size={48} color={theme.colors.brand} />
            <Text style={s.emptyTitle}>Havuz Boş</Text>
            <Text style={s.emptyText}>Başarısız bir soru fotoğrafı yükleyerek başla.</Text>
          </View>
        </ScrollView>
      ) : (
        <FlatList
          testID="question-grid"
          data={filtered}
          keyExtractor={item => item.id}
          numColumns={2}
          columnWrapperStyle={{ gap: 8, paddingHorizontal: 16 }}
          contentContainerStyle={{ paddingTop: 8, paddingBottom: 32, gap: 8 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.brand} />}
          renderItem={({ item }) => (
            <Pressable
              testID={`q-card-${item.id}`}
              onPress={() => setDetail(item)}
              style={[s.card, item.is_expired && { borderColor: theme.colors.danger }]}
            >
              {item.image_base64 ? (
                <Image source={{ uri: `data:image/jpeg;base64,${item.image_base64}` }} style={s.cardImg} />
              ) : (
                <View style={[s.cardImg, { backgroundColor: theme.colors.surfaceTertiary }]} />
              )}
              {item.is_expired && (
                <View style={s.expiredBadge}><Text style={s.expiredText}>SÜRESİ GEÇTİ</Text></View>
              )}
              {item.status === 'solved' && (
                <View style={s.solvedBadge}><Ionicons name="checkmark" size={12} color="#fff" /></View>
              )}
              {item.priority === 'Yüksek Öncelik' && item.status !== 'solved' && (
                <View style={s.priorityBadge}><Text style={s.priorityBadgeText}>YÜKSEK</Text></View>
              )}
              {item.is_mastered && (
                <View style={s.masteredBadge}>
                  <Ionicons name="trophy" size={10} color="#fff" />
                  <Text style={s.masteredBadgeText}>MASTER</Text>
                </View>
              )}
              {!item.is_mastered && item.due_today && item.status === 'pending' && (
                <View style={s.dueTodayBadge}>
                  <Text style={s.dueTodayText}>BUGÜN</Text>
                </View>
              )}
              <View style={s.cardMeta}>
                <View style={[s.reasonDot, { backgroundColor: REASON_COLORS[item.reason] || theme.colors.brand }]} />
                <View style={{ flex: 1 }}>
                  <Text style={s.cardCourse} numberOfLines={1}>{item.course}</Text>
                  <Text style={s.cardTopic} numberOfLines={1}>{item.topic}</Text>
                </View>
                {item.difficulty && (
                  <View style={[s.diffChip, { borderColor: DIFFICULTY_COLORS[item.difficulty] }]}>
                    <Text style={[s.diffChipText, { color: DIFFICULTY_COLORS[item.difficulty] }]}>{item.difficulty[0]}</Text>
                  </View>
                )}
              </View>
            </Pressable>
          )}
        />
      )}

      <AddQuestionModal
        visible={showAdd}
        onClose={() => setShowAdd(false)}
        onCreated={async () => { setShowAdd(false); await load(); }}
      />

      <DetailModal
        q={detail}
        onClose={() => setDetail(null)}
        onSolve={() => detail && setSolveTarget(detail)}
        onDelete={() => detail && setConfirmDelete(detail)}
        onAnswered={async () => { setDetail(null); await load(); }}
      />

      <SolveModal
        q={solveTarget}
        onClose={() => setSolveTarget(null)}
        onSubmit={(note, img) => solveTarget && solveOne(solveTarget.id, { solution_note: note, solution_image_base64: img })}
      />

      <ConfirmDeleteSheet
        q={confirmDelete}
        deleting={deleting}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deleteOne(confirmDelete.id)}
      />
    </SafeAreaView>
  );
}

// ---------------- Confirm Delete Bottom Sheet ----------------
function ConfirmDeleteSheet({ q, deleting, onCancel, onConfirm }: { q: Q | null; deleting: boolean; onCancel: () => void; onConfirm: () => void }) {
  if (!q) return null;
  return (
    <Modal visible={!!q} animationType="fade" transparent onRequestClose={onCancel}>
      <Pressable style={cd.overlay} onPress={deleting ? undefined : onCancel}>
        <Pressable style={cd.sheet} onPress={() => {}}>
          <View style={cd.handle} />
          <View style={cd.iconWrap}>
            <Ionicons name="warning" size={28} color={theme.colors.danger} />
          </View>
          <Text style={cd.title}>SORUYU SİL</Text>
          <Text style={cd.body}>
            <Text style={cd.bodyBold}>{q.course}</Text> — {q.topic}{'\n'}
            Bu soru kalıcı olarak silinecek. Devam edilsin mi?
          </Text>
          <View style={cd.btnRow}>
            <Pressable
              testID="confirm-delete-cancel"
              style={[cd.btnCancel, deleting && { opacity: 0.5 }]}
              onPress={onCancel}
              disabled={deleting}
            >
              <Text style={cd.btnCancelText}>VAZGEÇ</Text>
            </Pressable>
            <Pressable
              testID="confirm-delete-confirm"
              style={[cd.btnConfirm, deleting && { opacity: 0.6 }]}
              onPress={onConfirm}
              disabled={deleting}
            >
              {deleting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="trash" size={16} color="#fff" />
                  <Text style={cd.btnConfirmText}>SİL</Text>
                </>
              )}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ---------------- Add Question Modal ----------------
function AddQuestionModal({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: () => void }) {
  const [image, setImage] = useState<string | null>(null);
  const [courses, setCourses] = useState<Record<string, string[]>>({});
  const [reasons, setReasons] = useState<string[]>([]);
  const [publishers, setPublishers] = useState<string[]>([]);
  const [difficulties, setDifficulties] = useState<string[]>([]);
  const [priorities, setPriorities] = useState<Record<string, Record<string, string>>>({});
  const [course, setCourse] = useState('');
  const [topic, setTopic] = useState('');
  const [reason, setReason] = useState('');
  const [publisher, setPublisher] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'form' | 'course' | 'topic' | 'reason' | 'publisher' | 'difficulty'>('form');

  useEffect(() => {
    if (visible) {
      (async () => {
        try {
          const c = await api.constants();
          setCourses(c.courses);
          setReasons(c.reasons);
          setPublishers(c.publishers || []);
          setDifficulties(c.difficulties || []);
          setPriorities(c.topic_priorities || {});
        } catch (e) { console.log(e); }
      })();
      setImage(null); setCourse(''); setTopic(''); setReason(''); setPublisher(''); setDifficulty('');
      setError(null); setStep('form');
    }
  }, [visible]);

  const pickImage = async (source: 'camera' | 'library') => {
    let res;
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { setError('Kamera izni gerekli'); return; }
      res = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.5, allowsEditing: false });
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { setError('Galeri izni gerekli'); return; }
      res = await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.5, allowsEditing: false, mediaTypes: ImagePicker.MediaTypeOptions.Images });
    }
    if (!res.canceled && res.assets?.[0]?.base64) {
      setImage(res.assets[0].base64);
    }
  };

  const submit = async () => {
    if (!image) { setError('Fotoğraf gerekli'); return; }
    if (!course || !topic || !reason) { setError('Ders, konu ve sebep zorunlu'); return; }
    setSaving(true); setError(null);
    try {
      await api.createQuestion({
        image_base64: image, course, topic, reason,
        publisher: publisher || undefined,
        difficulty: difficulty || undefined,
      });
      onCreated();
    } catch (e: any) { setError(e.message || 'Kayıt başarısız'); }
    finally { setSaving(false); }
  };

  const courseList = Object.keys(courses);
  const topicList = course ? (courses[course] || []) : [];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={m.overlay}>
        <View style={m.sheet}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <View style={m.head}>
              <Text style={m.title}>{step === 'form' ? 'YENİ SORU EKLE' : step === 'course' ? 'DERS SEÇ' : step === 'topic' ? 'KONU SEÇ' : 'HATA SEBEBİ'}</Text>
              <Pressable testID="add-modal-close" onPress={step === 'form' ? onClose : () => setStep('form')}>
                <Ionicons name={step === 'form' ? 'close' : 'arrow-back'} size={24} color={theme.colors.onSurface} />
              </Pressable>
            </View>

            {step === 'form' && (
              <ScrollView contentContainerStyle={m.body} keyboardShouldPersistTaps="handled">
                <Text style={m.lbl}>FOTOĞRAF</Text>
                {image ? (
                  <View>
                    <Image source={{ uri: `data:image/jpeg;base64,${image}` }} style={m.preview} />
                    <Pressable testID="clear-image" onPress={() => setImage(null)} style={m.clearBtn}>
                      <Ionicons name="trash-outline" size={16} color={theme.colors.danger} />
                      <Text style={{ color: theme.colors.danger, fontSize: 12, fontWeight: '700' }}>KALDIR</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable testID="pick-camera" style={m.imgBtn} onPress={() => pickImage('camera')}>
                      <Ionicons name="camera" size={22} color={theme.colors.brand} />
                      <Text style={m.imgBtnText}>KAMERA</Text>
                    </Pressable>
                    <Pressable testID="pick-gallery" style={m.imgBtn} onPress={() => pickImage('library')}>
                      <Ionicons name="images" size={22} color={theme.colors.brand} />
                      <Text style={m.imgBtnText}>GALERİ</Text>
                    </Pressable>
                  </View>
                )}

                <Text style={m.lbl}>DERS</Text>
                <Pressable testID="select-course" style={m.dropdown} onPress={() => setStep('course')}>
                  <Text style={[m.ddText, !course && { color: theme.colors.muted }]}>{course || 'Ders seçin'}</Text>
                  <Ionicons name="chevron-forward" size={18} color={theme.colors.onSurfaceSecondary} />
                </Pressable>

                <Text style={m.lbl}>KONU</Text>
                <Pressable
                  testID="select-topic"
                  style={[m.dropdown, !course && { opacity: 0.5 }]}
                  onPress={() => course && setStep('topic')}
                  disabled={!course}
                >
                  <Text style={[m.ddText, !topic && { color: theme.colors.muted }]}>{topic || 'Konu seçin'}</Text>
                  <Ionicons name="chevron-forward" size={18} color={theme.colors.onSurfaceSecondary} />
                </Pressable>

                <Text style={m.lbl}>HATA SEBEBİ</Text>
                <Pressable testID="select-reason" style={m.dropdown} onPress={() => setStep('reason')}>
                  <Text style={[m.ddText, !reason && { color: theme.colors.muted }]}>{reason || 'Sebep seçin'}</Text>
                  <Ionicons name="chevron-forward" size={18} color={theme.colors.onSurfaceSecondary} />
                </Pressable>

                {course && topic && (
                  <View style={m.priorityHint}>
                    <View style={[m.priorityDot, { backgroundColor: PRIORITY_COLORS[priorities[course]?.[topic] || 'Orta Öncelik'] }]} />
                    <Text style={m.priorityHintText}>
                      ÖSYM ÖNCELİĞİ: {priorities[course]?.[topic] || 'Orta Öncelik'}
                    </Text>
                  </View>
                )}

                <Text style={m.lbl}>YAYINEVİ (OPSİYONEL)</Text>
                <Pressable testID="select-publisher" style={m.dropdown} onPress={() => setStep('publisher')}>
                  <Text style={[m.ddText, !publisher && { color: theme.colors.muted }]}>{publisher || 'Yayınevi Seçiniz'}</Text>
                  <Ionicons name="chevron-forward" size={18} color={theme.colors.onSurfaceSecondary} />
                </Pressable>

                <Text style={m.lbl}>ZORLUK SEVİYESİ (OPSİYONEL)</Text>
                <Pressable testID="select-difficulty" style={m.dropdown} onPress={() => setStep('difficulty')}>
                  <Text style={[m.ddText, !difficulty && { color: theme.colors.muted }]}>{difficulty || 'Zorluk Seçiniz'}</Text>
                  <Ionicons name="chevron-forward" size={18} color={theme.colors.onSurfaceSecondary} />
                </Pressable>

                {error && <Text style={m.err}>{error}</Text>}

                <Pressable testID="submit-question" style={[m.submit, saving && { opacity: 0.6 }]} onPress={submit} disabled={saving}>
                  {saving ? <ActivityIndicator color={theme.colors.onBrand} /> : <Text style={m.submitText}>KAYDET</Text>}
                </Pressable>
              </ScrollView>
            )}

            {step === 'course' && (
              <FlatList
                data={courseList}
                keyExtractor={i => i}
                renderItem={({ item }) => (
                  <Pressable testID={`opt-course-${item}`} style={m.optRow} onPress={() => { setCourse(item); setTopic(''); setStep('form'); }}>
                    <Text style={m.optText}>{item}</Text>
                    {course === item && <Ionicons name="checkmark" size={20} color={theme.colors.brand} />}
                  </Pressable>
                )}
              />
            )}

            {step === 'topic' && (
              <FlatList
                data={topicList}
                keyExtractor={i => i}
                renderItem={({ item }) => (
                  <Pressable testID={`opt-topic-${item}`} style={m.optRow} onPress={() => { setTopic(item); setStep('form'); }}>
                    <Text style={m.optText}>{item}</Text>
                    {topic === item && <Ionicons name="checkmark" size={20} color={theme.colors.brand} />}
                  </Pressable>
                )}
              />
            )}

            {step === 'reason' && (
              <FlatList
                data={reasons}
                keyExtractor={i => i}
                renderItem={({ item }) => (
                  <Pressable testID={`opt-reason-${item}`} style={m.optRow} onPress={() => { setReason(item); setStep('form'); }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={[s.reasonDot, { backgroundColor: REASON_COLORS[item] || theme.colors.brand }]} />
                      <Text style={m.optText}>{item}</Text>
                    </View>
                    {reason === item && <Ionicons name="checkmark" size={20} color={theme.colors.brand} />}
                  </Pressable>
                )}
              />
            )}

            {step === 'publisher' && (
              <FlatList
                data={['(Seçme)', ...publishers]}
                keyExtractor={i => i}
                renderItem={({ item }) => (
                  <Pressable
                    testID={`opt-publisher-${item}`}
                    style={m.optRow}
                    onPress={() => { setPublisher(item === '(Seçme)' ? '' : item); setStep('form'); }}
                  >
                    <Text style={m.optText}>{item}</Text>
                    {publisher === item && <Ionicons name="checkmark" size={20} color={theme.colors.brand} />}
                  </Pressable>
                )}
              />
            )}

            {step === 'difficulty' && (
              <FlatList
                data={['(Seçme)', ...difficulties]}
                keyExtractor={i => i}
                renderItem={({ item }) => (
                  <Pressable
                    testID={`opt-difficulty-${item}`}
                    style={m.optRow}
                    onPress={() => { setDifficulty(item === '(Seçme)' ? '' : item); setStep('form'); }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={[m.diffDot, { backgroundColor: DIFFICULTY_COLORS[item] || theme.colors.muted }]} />
                      <Text style={m.optText}>{item}</Text>
                    </View>
                    {difficulty === item && <Ionicons name="checkmark" size={20} color={theme.colors.brand} />}
                  </Pressable>
                )}
              />
            )}
          </KeyboardAvoidingView>
        </View>
      </View>
    </Modal>
  );
}

function DetailModal({ q, onClose, onSolve, onDelete, onAnswered }: { q: Q | null; onClose: () => void; onSolve: () => void; onDelete: () => void; onAnswered: () => void }) {
  const [blindMode, setBlindMode] = useState(false);
  const [blindResult, setBlindResult] = useState<'correct' | 'wrong' | null>(null);
  const [answering, setAnswering] = useState(false);
  const [similarOpen, setSimilarOpen] = useState(false);

  // Modal her açıldığında state sıfırlansın
  useEffect(() => {
    if (q) { setBlindMode(false); setBlindResult(null); setAnswering(false); setSimilarOpen(false); }
    // Sadece açılan sorunun id'sine bağlı olarak sıfırla
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.id]);

  if (!q) return null;

  const submitAnswer = async (correct: boolean) => {
    setAnswering(true);
    try {
      await api.answerQuestion(q.id, correct);
      setBlindResult(correct ? 'correct' : 'wrong');
      // Küçük gecikme ile geri bildirim göster, sonra kapa
      setTimeout(() => { onAnswered(); }, 900);
    } catch (e) { console.log(e); setAnswering(false); }
  };

  const hideSolutions = blindMode && blindResult === null;

  return (
    <Modal visible={!!q} animationType="fade" transparent onRequestClose={onClose}>
      <View style={m.overlay}>
        <View style={m.sheet}>
          <View style={m.head}>
            <Text style={m.title}>SORU DETAY</Text>
            <Pressable testID="detail-close" onPress={onClose}><Ionicons name="close" size={24} color={theme.colors.onSurface} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={m.body}>
            {q.image_base64 && <Image source={{ uri: `data:image/jpeg;base64,${q.image_base64}` }} style={m.detailImg} />}

            {/* Kör Test Modu Toggle */}
            <Pressable
              testID="blind-mode-toggle"
              style={[bm.toggleRow, blindMode && bm.toggleRowActive]}
              onPress={() => { setBlindMode(v => !v); setBlindResult(null); }}
            >
              <Ionicons name={blindMode ? 'eye-off' : 'eye'} size={18} color={blindMode ? '#fff' : theme.colors.brand} />
              <View style={{ flex: 1 }}>
                <Text style={[bm.toggleTitle, blindMode && { color: '#fff' }]}>KÖR TEST MODU {blindMode ? 'AÇIK' : 'KAPALI'}</Text>
                <Text style={[bm.toggleSub, blindMode && { color: 'rgba(255,255,255,0.75)' }]}>
                  {blindMode ? 'Çözüm/notlar gizli. Önce cevabınızı işaretleyin.' : 'Not ve çözümler açık gösterilir.'}
                </Text>
              </View>
              <View style={[bm.dot, blindMode && bm.dotOn]} />
            </Pressable>

            <View style={m.metaBlock}>
              <Text style={m.metaLbl}>DERS</Text><Text style={m.metaVal}>{q.course}</Text>
              <Text style={m.metaLbl}>KONU</Text><Text style={m.metaVal}>{q.topic}</Text>
              <Text style={m.metaLbl}>HATA SEBEBİ</Text><Text style={m.metaVal}>{q.reason}</Text>
              <Text style={m.metaLbl}>ÖSYM ÖNCELİĞİ</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <View style={[m.priBadge, { backgroundColor: PRIORITY_COLORS[q.priority || 'Orta Öncelik'] }]}>
                  <Text style={m.priBadgeText}>{(q.priority || 'Orta Öncelik').toUpperCase()}</Text>
                </View>
              </View>
              {q.publisher && (
                <>
                  <Text style={m.metaLbl}>YAYINEVİ</Text>
                  <Text style={m.metaVal}>{q.publisher}</Text>
                </>
              )}
              {q.difficulty && (
                <>
                  <Text style={m.metaLbl}>ZORLUK</Text>
                  <Text style={[m.metaVal, { color: DIFFICULTY_COLORS[q.difficulty] || theme.colors.onSurface }]}>{q.difficulty}</Text>
                </>
              )}
              {/* Leitner ilerleme */}
              <Text style={m.metaLbl}>LEITNER İLERLEMESİ</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                {[0, 1, 2, 3].map(i => (
                  <View key={i} style={[bm.stageDot, i <= (q.leitner_stage || 0) && bm.stageDotOn, q.is_mastered && bm.stageDotMastered]} />
                ))}
                <Text style={bm.stageText}>
                  Aşama {q.leitner_stage || 0}/3
                  {q.correct_streak ? ` · ${q.correct_streak}× seri` : ''}
                  {q.is_mastered ? ' · USTALAŞTI' : ''}
                </Text>
              </View>
              <Text style={m.metaLbl}>DURUM</Text>
              <Text style={[m.metaVal, { color: q.status === 'solved' ? theme.colors.success : (q.is_expired ? theme.colors.danger : theme.colors.brand) }]}>
                {q.status === 'solved' ? 'Çözüldü' : (q.is_expired ? 'Süresi Geçti' : 'Bekliyor')}
              </Text>
            </View>

            {/* Kör test modu aktifken çözüm notu ve AI Tutor gizlenir */}
            {!hideSolutions && q.status === 'solved' && (q.solution_note || q.solution_image_base64) && (
              <View style={m.solBlock}>
                <View style={m.solHead}>
                  <Ionicons name="bulb-outline" size={16} color={theme.colors.success} />
                  <Text style={m.solHeadText}>ÇÖZÜM NOTU</Text>
                </View>
                {q.solution_note ? (
                  <Text testID="detail-solution-note" style={m.solNote}>{q.solution_note}</Text>
                ) : null}
                {q.solution_image_base64 ? (
                  <Image
                    testID="detail-solution-image"
                    source={{ uri: `data:image/jpeg;base64,${q.solution_image_base64}` }}
                    style={m.solImg}
                  />
                ) : null}
              </View>
            )}

            {/* Kör test modunda: cevap butonları */}
            {blindMode && q.status === 'pending' && (
              <View style={bm.answerBox}>
                <Text style={bm.answerTitle}>CEVABINIZ NEYDİ?</Text>
                <Text style={bm.answerSub}>Doğru işaretlerseniz sonraki tekrar ertelenir. Yanlışsa aşama sıfırlanır.</Text>
                {blindResult === null ? (
                  <View style={bm.answerRow}>
                    <Pressable testID="blind-wrong-btn" style={[bm.wrongBtn, answering && { opacity: 0.5 }]} onPress={() => !answering && submitAnswer(false)} disabled={answering}>
                      <Ionicons name="close-circle" size={18} color="#fff" />
                      <Text style={bm.wrongText}>YANLIŞ BİLDİM</Text>
                    </Pressable>
                    <Pressable testID="blind-correct-btn" style={[bm.correctBtn, answering && { opacity: 0.5 }]} onPress={() => !answering && submitAnswer(true)} disabled={answering}>
                      <Ionicons name="checkmark-circle" size={18} color="#fff" />
                      <Text style={bm.correctText}>DOĞRU BİLDİM</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={[bm.resultBox, { backgroundColor: blindResult === 'correct' ? theme.colors.success : theme.colors.danger }]}>
                    <Ionicons name={blindResult === 'correct' ? 'trophy' : 'refresh'} size={20} color="#fff" />
                    <Text style={bm.resultText}>
                      {blindResult === 'correct' ? 'Tebrikler! Tekrar zamanı ileri alındı.' : 'Konuyu tekrar çalış — 1 gün sonra tekrar.'}
                    </Text>
                  </View>
                )}
              </View>
            )}

            {!hideSolutions && <AiTutorCard qid={q.id} />}

            {/* AI Benzer Soru Üretici — daima erişilebilir */}
            <Pressable
              testID="generate-similar-btn"
              style={sim.btn}
              onPress={() => setSimilarOpen(true)}
            >
              <Ionicons name="copy" size={16} color="#fff" />
              <Text style={sim.btnText}>3 BENZER SORU ÜRET</Text>
            </Pressable>

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
              {q.status === 'pending' && !blindMode && (
                <Pressable testID="detail-solve" style={m.submit} onPress={onSolve}>
                  <Text style={m.submitText}>ÇÖZÜLDÜ İŞARETLE</Text>
                </Pressable>
              )}
              <Pressable testID="detail-delete" style={[m.submit, { backgroundColor: theme.colors.surfaceTertiary, borderWidth: 1, borderColor: theme.colors.danger }]} onPress={onDelete}>
                <Text style={[m.submitText, { color: theme.colors.danger }]}>SİL</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
      <SimilarQuestionsModal visible={similarOpen} onClose={() => setSimilarOpen(false)} qid={q.id} />
    </Modal>
  );
}

// ---------------- AI Benzer Soru Modal ----------------
function SimilarQuestionsModal({ visible, onClose, qid }: { visible: boolean; onClose: () => void; qid: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<{ question: string; choices: string[]; answer: string; explanation: string }[]>([]);
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (visible) {
      setItems([]); setError(null); setRevealed({});
      (async () => {
        setLoading(true);
        try {
          const r = await api.generateSimilar(qid);
          setItems(r.questions || []);
          if (!r.questions || r.questions.length === 0) setError('Soru üretilemedi. Tekrar deneyin.');
        } catch (e: any) { setError(e.message || 'İstek başarısız'); }
        finally { setLoading(false); }
      })();
    }
  }, [visible, qid]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={m.overlay}>
        <View style={m.sheet}>
          <View style={m.head}>
            <Text style={m.title}>AI · 3 BENZER SORU</Text>
            <Pressable testID="similar-close" onPress={onClose}>
              <Ionicons name="close" size={24} color={theme.colors.onSurface} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={m.body}>
            {loading && (
              <View style={{ padding: 32, alignItems: 'center' }}>
                <ActivityIndicator color="#8B5CF6" />
                <Text style={{ color: theme.colors.onSurfaceSecondary, marginTop: 12, fontSize: 12 }}>AI benzer sorular üretiyor…</Text>
              </View>
            )}
            {error && (
              <View style={sim.err}>
                <Text style={sim.errText}>{error}</Text>
              </View>
            )}
            {items.map((it, i) => (
              <View key={i} testID={`similar-q-${i}`} style={sim.qCard}>
                <View style={sim.qHead}>
                  <View style={sim.qBadge}><Text style={sim.qBadgeText}>#{i + 1}</Text></View>
                  <Text style={sim.qCourse}>BENZER SORU</Text>
                </View>
                <Text style={sim.qText}>{it.question}</Text>
                {it.choices.map((ch, ci) => (
                  <View key={ci} style={sim.choiceRow}>
                    <Text style={sim.choiceText}>{ch}</Text>
                  </View>
                ))}
                {revealed[i] ? (
                  <View style={sim.answerBox}>
                    <Text style={sim.answerLbl}>DOĞRU CEVAP: <Text style={sim.answerVal}>{it.answer}</Text></Text>
                    {it.explanation ? <Text style={sim.explText}>{it.explanation}</Text> : null}
                  </View>
                ) : (
                  <Pressable
                    testID={`similar-reveal-${i}`}
                    style={sim.revealBtn}
                    onPress={() => setRevealed(prev => ({ ...prev, [i]: true }))}
                  >
                    <Ionicons name="eye" size={14} color={theme.colors.brand} />
                    <Text style={sim.revealText}>CEVABI GÖSTER</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}


// ---------------- AI Tutor Card ----------------
function AiTutorCard({ qid }: { qid: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<any | null>(null);
  const [rawText, setRawText] = useState<string | null>(null);
  const [solutionText, setSolutionText] = useState<string | null>(null);
  const [solLoading, setSolLoading] = useState(false);
  const [solError, setSolError] = useState<string | null>(null);

  const runAnalysis = async () => {
    setLoading(true); setError(null);
    try {
      const r = await api.aiTutor(qid, false);
      if (r.parsed) setAnalysis(r.parsed);
      else setRawText(r.raw || 'Yanıt alınamadı.');
    } catch (e: any) {
      setError(e.message || 'AI çağrısı başarısız.');
    } finally {
      setLoading(false);
    }
  };

  const revealSolution = async () => {
    setSolLoading(true); setSolError(null);
    try {
      const r = await api.aiTutor(qid, true);
      setSolutionText(r.text || 'Yanıt alınamadı.');
    } catch (e: any) {
      setSolError(e.message || 'Çözüm alınamadı.');
    } finally {
      setSolLoading(false);
    }
  };

  const stars = (n: number) => '★'.repeat(Math.max(0, Math.min(5, n))) + '☆'.repeat(5 - Math.max(0, Math.min(5, n)));

  return (
    <View style={ai.card}>
      <View style={ai.header}>
        <View style={ai.headerLeft}>
          <Ionicons name="sparkles" size={16} color="#8B5CF6" />
          <Text style={ai.headerText}>AI TAKTİK & ÖSYM ANALİZİ</Text>
        </View>
        <View style={ai.aiPill}><Text style={ai.aiPillText}>AI</Text></View>
      </View>

      {!analysis && !rawText && !error && (
        <Pressable testID="ai-tutor-run" style={ai.runBtn} onPress={runAnalysis} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : (
            <>
              <Ionicons name="flash" size={16} color="#fff" />
              <Text style={ai.runBtnText}>ANALİZİ BAŞLAT</Text>
            </>
          )}
        </Pressable>
      )}

      {error && (
        <View style={ai.errorBox}>
          <Text style={ai.errorText}>{error}</Text>
          <Pressable testID="ai-tutor-retry" style={ai.retryBtn} onPress={runAnalysis} disabled={loading}>
            <Ionicons name="refresh" size={14} color={theme.colors.brand} />
            <Text style={ai.retryText}>{loading ? 'Deneniyor…' : 'TEKRAR DENE'}</Text>
          </Pressable>
        </View>
      )}

      {analysis && (
        <View>
          <View style={ai.row}>
            <Text style={ai.rowLabel}>ÖSYM BENZERLİĞİ</Text>
            <Text testID="ai-stars" style={ai.stars}>{stars(analysis.exam_similarity_stars || 3)}</Text>
          </View>
          <View style={ai.confRow}>
            <View style={[ai.confBadge, {
              backgroundColor: analysis.confidence === 'Yüksek' ? theme.colors.success
                : analysis.confidence === 'Orta' ? theme.colors.brand : theme.colors.danger
            }]}>
              <Text style={ai.confText}>GÜVEN: {(analysis.confidence || 'Orta').toUpperCase()}</Text>
            </View>
          </View>
          <Text style={ai.sectionLbl}>KONUNUN ÖNEMİ</Text>
          <Text style={ai.sectionText}>{analysis.concept_importance}</Text>
          <Text style={ai.sectionLbl}>ÖSYM&apos;NİN SIK KURDUĞU TUZAK</Text>
          <Text style={ai.sectionText}>{analysis.typical_trap}</Text>
          <Text style={ai.sectionLbl}>STRATEJİK İPUCU</Text>
          <Text style={ai.sectionText}>{analysis.strategic_hint}</Text>
          {Array.isArray(analysis.socratic_steps) && analysis.socratic_steps.length > 0 && (
            <>
              <Text style={ai.sectionLbl}>SOKRATİK REHBER</Text>
              {analysis.socratic_steps.map((step: string, i: number) => (
                <View key={i} style={ai.stepRow}>
                  <View style={ai.stepBullet}><Text style={ai.stepBulletText}>{i + 1}</Text></View>
                  <Text style={ai.stepText}>{step}</Text>
                </View>
              ))}
            </>
          )}

          {!solutionText && !solError && (
            <Pressable testID="ai-tutor-reveal" style={ai.revealBtn} onPress={revealSolution} disabled={solLoading}>
              {solLoading ? <ActivityIndicator color={theme.colors.onBrand} /> : (
                <>
                  <Ionicons name="eye" size={16} color={theme.colors.onBrand} />
                  <Text style={ai.revealText}>ÇÖZÜMÜ GÖSTER</Text>
                </>
              )}
            </Pressable>
          )}

          {solError && (
            <View style={ai.errorBox}>
              <Text style={ai.errorText}>{solError}</Text>
              <Pressable testID="ai-tutor-reveal-retry" style={ai.retryBtn} onPress={revealSolution}>
                <Ionicons name="refresh" size={14} color={theme.colors.brand} />
                <Text style={ai.retryText}>TEKRAR DENE</Text>
              </Pressable>
            </View>
          )}

          {solutionText && (
            <View style={ai.solutionBox}>
              <View style={ai.solHead2}>
                <Ionicons name="checkmark-done" size={14} color={theme.colors.success} />
                <Text style={ai.solHeadText2}>REHBERLİ ÇÖZÜM</Text>
              </View>
              <Text testID="ai-solution-text" style={ai.solutionText}>{solutionText}</Text>
            </View>
          )}
        </View>
      )}

      {rawText && !analysis && (
        <View>
          <Text style={ai.sectionText}>{rawText}</Text>
        </View>
      )}
    </View>
  );
}


// ---------------- Solve Modal (note + optional solution image) ----------------
function SolveModal({ q, onClose, onSubmit }: { q: Q | null; onClose: () => void; onSubmit: (note: string, img: string) => void }) {
  const [note, setNote] = useState('');
  const [img, setImg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (q) { setNote(''); setImg(null); setSaving(false); setErr(null); }
  }, [q]);

  if (!q) return null;

  const pick = async (src: 'camera' | 'library') => {
    let res;
    if (src === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { setErr('Kamera izni gerekli'); return; }
      res = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.5 });
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { setErr('Galeri izni gerekli'); return; }
      res = await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.5, mediaTypes: ImagePicker.MediaTypeOptions.Images });
    }
    if (!res.canceled && res.assets?.[0]?.base64) setImg(res.assets[0].base64);
  };

  const submit = async () => {
    setSaving(true);
    onSubmit(note.trim(), img || '');
  };

  return (
    <Modal visible={!!q} animationType="slide" transparent onRequestClose={onClose}>
      <View style={m.overlay}>
        <View style={m.sheet}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <View style={m.head}>
              <Text style={m.title}>ÇÖZÜM NOTU EKLE</Text>
              <Pressable testID="solve-modal-close" onPress={onClose}>
                <Ionicons name="close" size={24} color={theme.colors.onSurface} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={m.body} keyboardShouldPersistTaps="handled">
              <Text style={m.lbl}>SORU</Text>
              <View style={sv.qBox}>
                <Text style={sv.qCourse}>{q.course}</Text>
                <Text style={sv.qTopic}>{q.topic}</Text>
              </View>

              <Text style={m.lbl}>ÇÖZÜM NOTU (OPSİYONEL)</Text>
              <TextInput
                testID="solve-note-input"
                style={sv.noteInput}
                value={note}
                onChangeText={setNote}
                placeholder="Hatırlatıcı metin, çözüm ipucu…"
                placeholderTextColor={theme.colors.muted}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />

              <Text style={m.lbl}>ÇÖZÜM FOTOĞRAFI (OPSİYONEL)</Text>
              {img ? (
                <View>
                  <Image source={{ uri: `data:image/jpeg;base64,${img}` }} style={m.preview} />
                  <Pressable testID="solve-clear-image" onPress={() => setImg(null)} style={m.clearBtn}>
                    <Ionicons name="trash-outline" size={16} color={theme.colors.danger} />
                    <Text style={{ color: theme.colors.danger, fontSize: 12, fontWeight: '700' }}>KALDIR</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable testID="solve-pick-camera" style={m.imgBtn} onPress={() => pick('camera')}>
                    <Ionicons name="camera" size={22} color={theme.colors.brand} />
                    <Text style={m.imgBtnText}>KAMERA</Text>
                  </Pressable>
                  <Pressable testID="solve-pick-gallery" style={m.imgBtn} onPress={() => pick('library')}>
                    <Ionicons name="images" size={22} color={theme.colors.brand} />
                    <Text style={m.imgBtnText}>GALERİ</Text>
                  </Pressable>
                </View>
              )}

              {err && <Text style={m.err}>{err}</Text>}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
                <Pressable testID="solve-skip" style={[sv.skipBtn, saving && { opacity: 0.5 }]} onPress={submit} disabled={saving}>
                  <Text style={sv.skipText}>NOT EKLEMEDEN KAYDET</Text>
                </Pressable>
              </View>
              <Pressable testID="solve-submit" style={[m.submit, saving && { opacity: 0.6 }]} onPress={submit} disabled={saving}>
                {saving ? <ActivityIndicator color={theme.colors.onBrand} /> : <Text style={m.submitText}>ÇÖZÜLDÜ OLARAK KAYDET</Text>}
              </Pressable>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </View>
    </Modal>
  );
}


const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.surface },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', padding: theme.spacing.lg },
  hLabel: { color: theme.colors.onSurfaceSecondary, fontSize: 10, letterSpacing: 2, fontWeight: '700' },
  hTitle: { color: theme.colors.onSurface, fontSize: 22, fontWeight: '900', marginTop: 2 },
  addBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.brand, paddingHorizontal: 12, paddingVertical: 10, borderRadius: theme.radius.sm, gap: 4 },
  addBtnText: { color: theme.colors.onBrand, fontWeight: '900', fontSize: 12, letterSpacing: 1 },
  chipRow: { height: 56, justifyContent: 'center' },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: theme.radius.pill, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  chipActive: { backgroundColor: theme.colors.brand, borderColor: theme.colors.brand },
  chipText: { color: theme.colors.onSurfaceSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  chipTextActive: { color: theme.colors.onBrand },
  emptyWrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.xl },
  emptyBox: { alignItems: 'center', padding: theme.spacing.xl, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, gap: 8 },
  emptyTitle: { color: theme.colors.onSurface, fontSize: 18, fontWeight: '900', letterSpacing: 1 },
  emptyText: { color: theme.colors.onSurfaceSecondary, fontSize: 13, textAlign: 'center' },
  card: { flex: 1, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, overflow: 'hidden' },
  cardImg: { width: '100%', aspectRatio: 1 },
  expiredBadge: { position: 'absolute', top: 6, left: 6, backgroundColor: theme.colors.danger, paddingHorizontal: 6, paddingVertical: 2 },
  expiredText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  solvedBadge: { position: 'absolute', top: 6, right: 6, backgroundColor: theme.colors.success, width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.pill },
  priorityBadge: { position: 'absolute', bottom: 44, right: 6, backgroundColor: '#EF4444', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 2 },
  priorityBadgeText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  masteredBadge: { position: 'absolute', top: 6, left: 6, backgroundColor: '#8B5CF6', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 2, flexDirection: 'row', alignItems: 'center', gap: 3 },
  masteredBadgeText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  dueTodayBadge: { position: 'absolute', bottom: 44, left: 6, backgroundColor: '#F59E0B', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 2 },
  dueTodayText: { color: '#000', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', padding: 8, gap: 8 },
  reasonDot: { width: 8, height: 8, borderRadius: 4 },
  cardCourse: { color: theme.colors.onSurface, fontSize: 11, fontWeight: '800' },
  cardTopic: { color: theme.colors.onSurfaceSecondary, fontSize: 10 },
  diffChip: { borderWidth: 1, width: 20, height: 20, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.sm },
  diffChipText: { fontSize: 10, fontWeight: '900' },
});

const m = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: theme.colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, height: '90%', borderWidth: 1, borderColor: theme.colors.border },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  title: { color: theme.colors.onSurface, fontSize: 14, fontWeight: '900', letterSpacing: 1.5 },
  body: { padding: 16, paddingBottom: 32 },
  lbl: { color: theme.colors.onSurfaceSecondary, fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginTop: 16, marginBottom: 8 },
  preview: { width: '100%', height: 200, borderRadius: theme.radius.md, backgroundColor: theme.colors.surfaceTertiary },
  clearBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8, alignSelf: 'flex-start' },
  imgBtn: { flex: 1, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: 16, alignItems: 'center', gap: 4, borderRadius: theme.radius.md },
  imgBtnText: { color: theme.colors.onSurface, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  dropdown: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: 14, borderRadius: theme.radius.sm },
  ddText: { flex: 1, color: theme.colors.onSurface, fontSize: 14 },
  err: { color: theme.colors.danger, marginTop: 12, fontSize: 12 },
  submit: { flex: 1, backgroundColor: theme.colors.brand, padding: 14, alignItems: 'center', marginTop: 20, borderRadius: theme.radius.sm },
  submitText: { color: theme.colors.onBrand, fontWeight: '900', letterSpacing: 1, fontSize: 13 },
  optRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  optText: { color: theme.colors.onSurface, fontSize: 14 },
  detailImg: { width: '100%', height: 250, borderRadius: theme.radius.md, backgroundColor: theme.colors.surfaceTertiary },
  metaBlock: { marginTop: 16, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: 12, borderRadius: theme.radius.md },
  metaLbl: { color: theme.colors.onSurfaceSecondary, fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginTop: 8 },
  metaVal: { color: theme.colors.onSurface, fontSize: 14, fontWeight: '700', marginTop: 2 },
  priorityHint: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingHorizontal: 4 },
  priorityDot: { width: 8, height: 8, borderRadius: 4 },
  priorityHintText: { color: theme.colors.onSurfaceSecondary, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  diffDot: { width: 8, height: 8, borderRadius: 4 },
  priBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 2 },
  priBadgeText: { color: '#fff', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  solBlock: { marginTop: 16, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.success, borderLeftWidth: 4, padding: 12, borderRadius: theme.radius.md },
  solHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  solHeadText: { color: theme.colors.success, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  solNote: { color: theme.colors.onSurface, fontSize: 13, lineHeight: 20, marginBottom: 8 },
  solImg: { width: '100%', height: 180, borderRadius: theme.radius.sm, backgroundColor: theme.colors.surfaceTertiary, marginTop: 4 },
});

const sv = StyleSheet.create({
  qBox: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: 12, borderRadius: theme.radius.md },
  qCourse: { color: theme.colors.brand, fontSize: 13, fontWeight: '800' },
  qTopic: { color: theme.colors.onSurfaceSecondary, fontSize: 12, marginTop: 2 },
  noteInput: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, color: theme.colors.onSurface, padding: 12, fontSize: 14, borderRadius: theme.radius.sm, minHeight: 90 },
  skipBtn: { flex: 1, backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.colors.border, paddingVertical: 10, alignItems: 'center', borderRadius: theme.radius.sm },
  skipText: { color: theme.colors.onSurfaceSecondary, fontWeight: '700', letterSpacing: 1, fontSize: 11 },
});

const ai = StyleSheet.create({
  card: { marginTop: 16, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: '#8B5CF6', borderLeftWidth: 4, padding: 12, borderRadius: theme.radius.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerText: { color: theme.colors.onSurface, fontSize: 12, fontWeight: '900', letterSpacing: 1.2 },
  aiPill: { backgroundColor: '#8B5CF6', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 2 },
  aiPillText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  runBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#8B5CF6', paddingVertical: 12, borderRadius: theme.radius.sm },
  runBtnText: { color: '#fff', fontWeight: '900', letterSpacing: 1.2, fontSize: 12 },
  errorBox: { backgroundColor: '#7F1D1D', borderWidth: 1, borderColor: theme.colors.danger, padding: 10, borderRadius: theme.radius.sm, marginTop: 6 },
  errorText: { color: '#fff', fontSize: 12 },
  retryBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  retryText: { color: theme.colors.brand, fontWeight: '900', fontSize: 11, letterSpacing: 1 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  rowLabel: { color: theme.colors.onSurfaceSecondary, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  stars: { color: '#F59E0B', fontSize: 18, fontWeight: '900', letterSpacing: 2 },
  confRow: { flexDirection: 'row', marginBottom: 8 },
  confBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 2 },
  confText: { color: '#fff', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  sectionLbl: { color: '#8B5CF6', fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginTop: 12, marginBottom: 4 },
  sectionText: { color: theme.colors.onSurface, fontSize: 13, lineHeight: 20 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 6 },
  stepBullet: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#8B5CF6', alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stepBulletText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  stepText: { flex: 1, color: theme.colors.onSurface, fontSize: 13, lineHeight: 19 },
  revealBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: theme.colors.brand, paddingVertical: 11, borderRadius: theme.radius.sm, marginTop: 14 },
  revealText: { color: theme.colors.onBrand, fontWeight: '900', letterSpacing: 1.2, fontSize: 12 },
  solutionBox: { backgroundColor: theme.colors.surfaceTertiary, borderWidth: 1, borderColor: theme.colors.success, borderLeftWidth: 3, padding: 10, borderRadius: theme.radius.sm, marginTop: 12 },
  solHead2: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 },
  solHeadText2: { color: theme.colors.success, fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
  solutionText: { color: theme.colors.onSurface, fontSize: 13, lineHeight: 20 },
});


const bm = StyleSheet.create({
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, padding: 12, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.brand, borderLeftWidth: 4, borderRadius: theme.radius.md },
  toggleRowActive: { backgroundColor: theme.colors.brand, borderColor: theme.colors.brand },
  toggleTitle: { color: theme.colors.onSurface, fontSize: 12, fontWeight: '900', letterSpacing: 1.2 },
  toggleSub: { color: theme.colors.onSurfaceSecondary, fontSize: 10, marginTop: 2 },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: theme.colors.surfaceTertiary, borderWidth: 2, borderColor: theme.colors.border },
  dotOn: { backgroundColor: '#fff', borderColor: '#fff' },
  stageDot: { width: 18, height: 6, borderRadius: 3, backgroundColor: theme.colors.surfaceTertiary },
  stageDotOn: { backgroundColor: theme.colors.brand },
  stageDotMastered: { backgroundColor: '#8B5CF6' },
  stageText: { color: theme.colors.onSurfaceSecondary, fontSize: 11, fontWeight: '700', marginLeft: 6 },
  answerBox: { marginTop: 16, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.brand, padding: 12, borderRadius: theme.radius.md },
  answerTitle: { color: theme.colors.onSurface, fontSize: 12, fontWeight: '900', letterSpacing: 1.5 },
  answerSub: { color: theme.colors.onSurfaceSecondary, fontSize: 11, marginTop: 4, marginBottom: 12 },
  answerRow: { flexDirection: 'row', gap: 10 },
  wrongBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: theme.colors.danger, paddingVertical: 12, borderRadius: theme.radius.sm },
  wrongText: { color: '#fff', fontWeight: '900', fontSize: 12, letterSpacing: 1 },
  correctBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: theme.colors.success, paddingVertical: 12, borderRadius: theme.radius.sm },
  correctText: { color: '#fff', fontWeight: '900', fontSize: 12, letterSpacing: 1 },
  resultBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: theme.radius.sm },
  resultText: { flex: 1, color: '#fff', fontSize: 12, fontWeight: '800' },
});

const sim = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#8B5CF6', paddingVertical: 12, borderRadius: theme.radius.sm, marginTop: 16 },
  btnText: { color: '#fff', fontWeight: '900', fontSize: 12, letterSpacing: 1.2 },
  qCard: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, borderLeftWidth: 3, borderLeftColor: '#8B5CF6', padding: 12, borderRadius: theme.radius.md, marginBottom: 12 },
  qHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  qBadge: { backgroundColor: '#8B5CF6', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 2 },
  qBadgeText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  qCourse: { color: theme.colors.onSurfaceSecondary, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  qText: { color: theme.colors.onSurface, fontSize: 13, lineHeight: 20, marginBottom: 8 },
  choiceRow: { paddingVertical: 4 },
  choiceText: { color: theme.colors.onSurfaceSecondary, fontSize: 12 },
  revealBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 8, paddingVertical: 8, borderWidth: 1, borderColor: theme.colors.brand, borderRadius: theme.radius.sm },
  revealText: { color: theme.colors.brand, fontWeight: '900', fontSize: 11, letterSpacing: 1 },
  answerBox: { marginTop: 8, backgroundColor: theme.colors.surfaceTertiary, borderLeftWidth: 3, borderLeftColor: theme.colors.success, padding: 10, borderRadius: theme.radius.sm },
  answerLbl: { color: theme.colors.onSurfaceSecondary, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  answerVal: { color: theme.colors.success, fontWeight: '900', fontSize: 13 },
  explText: { color: theme.colors.onSurface, fontSize: 12, marginTop: 6, lineHeight: 18 },
  err: { padding: 16, backgroundColor: '#7F1D1D', borderRadius: theme.radius.sm },
  errText: { color: '#fff', fontSize: 12 },
});


const cd = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: theme.colors.surfaceSecondary, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, borderColor: theme.colors.borderStrong, padding: 20, paddingBottom: 32, alignItems: 'center' },
  handle: { width: 40, height: 4, backgroundColor: theme.colors.borderStrong, borderRadius: 2, marginBottom: 16 },
  iconWrap: { width: 56, height: 56, backgroundColor: '#7F1D1D', borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { color: theme.colors.onSurface, fontSize: 18, fontWeight: '900', letterSpacing: 1.5, marginBottom: 8 },
  body: { color: theme.colors.onSurfaceSecondary, fontSize: 13, textAlign: 'center', lineHeight: 20, marginBottom: 20, paddingHorizontal: 12 },
  bodyBold: { color: theme.colors.onSurface, fontWeight: '800' },
  btnRow: { flexDirection: 'row', gap: 10, width: '100%' },
  btnCancel: { flex: 1, backgroundColor: theme.colors.surfaceTertiary, borderWidth: 1, borderColor: theme.colors.border, padding: 14, alignItems: 'center', borderRadius: theme.radius.sm },
  btnCancelText: { color: theme.colors.onSurface, fontWeight: '800', letterSpacing: 1.5, fontSize: 12 },
  btnConfirm: { flex: 1, backgroundColor: theme.colors.danger, padding: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6, borderRadius: theme.radius.sm },
  btnConfirmText: { color: '#fff', fontWeight: '900', letterSpacing: 1.5, fontSize: 12 },
});

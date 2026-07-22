import { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, useRouter } from 'expo-router';
import { theme } from '@/src/lib/theme';
import { useAuth } from '@/src/lib/auth-context';

export default function RegisterScreen() {
  const { register } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    if (!email || !password) { setError('E-posta ve şifre gerekli'); return; }
    if (password.length < 6) { setError('Şifre en az 6 karakter olmalı'); return; }
    setLoading(true); setError(null);
    try {
      await register(email.trim(), password);
      router.replace('/(tabs)/panel');
    } catch (e: any) {
      setError(e.message || 'Kayıt başarısız');
    } finally { setLoading(false); }
  };

  return (
    <SafeAreaView style={s.root} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <View style={s.header}>
            <Text style={s.brand}>KAYIT</Text>
            <View style={s.divider} />
            <Text style={s.subtitle}>Yeni hesap oluştur.</Text>
          </View>

          <View style={s.form}>
            <Text style={s.label}>E-POSTA</Text>
            <TextInput
              testID="register-email-input"
              style={s.input}
              value={email} onChangeText={setEmail}
              placeholder="ornek@mail.com"
              placeholderTextColor={theme.colors.muted}
              autoCapitalize="none" keyboardType="email-address"
            />
            <Text style={s.label}>ŞİFRE</Text>
            <TextInput
              testID="register-password-input"
              style={s.input}
              value={password} onChangeText={setPassword}
              placeholder="En az 6 karakter"
              placeholderTextColor={theme.colors.muted}
              secureTextEntry
            />
            {error && <Text testID="register-error" style={s.error}>{error}</Text>}
            <Pressable testID="register-submit-button" style={[s.btn, loading && { opacity: 0.6 }]} onPress={onSubmit} disabled={loading}>
              {loading ? <ActivityIndicator color={theme.colors.onBrand} /> : <Text style={s.btnText}>KAYIT OL</Text>}
            </Pressable>
            <Link href="/(auth)/login" asChild>
              <Pressable testID="go-to-login" style={s.linkBtn}>
                <Text style={s.linkText}>Hesabın var mı? <Text style={s.linkAccent}>Giriş yap</Text></Text>
              </Pressable>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.surface },
  scroll: { flexGrow: 1, padding: theme.spacing.xl, justifyContent: 'center' },
  header: { marginBottom: theme.spacing.xxxl },
  brand: { fontSize: 48, fontWeight: '900', color: theme.colors.brand, letterSpacing: 4 },
  divider: { height: 2, backgroundColor: theme.colors.brand, width: 60, marginTop: theme.spacing.md },
  subtitle: { color: theme.colors.onSurfaceSecondary, fontSize: 14, marginTop: theme.spacing.md },
  form: {},
  label: { color: theme.colors.onSurfaceSecondary, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: theme.spacing.sm, marginTop: theme.spacing.md },
  input: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, color: theme.colors.onSurface, padding: theme.spacing.md, fontSize: 15, borderRadius: theme.radius.sm },
  error: { color: theme.colors.danger, marginTop: theme.spacing.md, fontSize: 13 },
  btn: { backgroundColor: theme.colors.brand, padding: theme.spacing.lg, marginTop: theme.spacing.xl, alignItems: 'center', borderRadius: theme.radius.sm },
  btnText: { color: theme.colors.onBrand, fontSize: 15, fontWeight: '800', letterSpacing: 1.5 },
  linkBtn: { marginTop: theme.spacing.xl, alignItems: 'center' },
  linkText: { color: theme.colors.onSurfaceSecondary, fontSize: 13 },
  linkAccent: { color: theme.colors.brand, fontWeight: '700' },
});

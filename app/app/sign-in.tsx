import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Mark } from '@/components/Brand';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Txt } from '@/components/Txt';
import { useAuth } from '@/hooks/useAuth';
import { color, font, layoutFor, motion, radius, size, space } from '@/theme/tokens';

export default function SignIn() {
  const { signIn, signUp } = useAuth();
  const { width } = useWindowDimensions();
  const { gutter } = layoutFor(width);
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const submit = async () => {
    if (!email.includes('@') || password.length < 6) {
      setMessage('Enter your email and a password of at least 6 characters.');
      return;
    }
    setBusy(true);
    setMessage(null);
    const err = mode === 'in' ? await signIn(email.trim(), password) : await signUp(email.trim(), password);
    setBusy(false);
    if (err) setMessage(err);
  };

  const ok = message?.startsWith('Account created');

  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView behavior="height" style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={[s.content, { paddingHorizontal: gutter + 4 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={FadeInDown.duration(motion.slow)} style={s.top}>
            <View style={s.badge}>
              <Mark size={44} cut={color.surface} />
            </View>
            <Txt style={s.word}>Sentrics</Txt>
            <Txt variant="lead" style={{ color: color.text2, maxWidth: 320 }}>
              Your helmet watches the road with you. If you fall, the people you trust find out fast.
            </Txt>
          </Animated.View>

          <Animated.View entering={FadeInDown.duration(motion.slow).delay(120)} style={s.form}>
            <View style={s.tabs} accessibilityRole="tablist">
              {(['in', 'up'] as const).map((m) => {
                const on = mode === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => {
                      setMode(m);
                      setMessage(null);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    style={[s.tab, on && s.tabOn]}
                  >
                    <Txt style={[s.tabText, on && { color: color.text }]}>{m === 'in' ? 'Sign in' : 'Create account'}</Txt>
                  </Pressable>
                );
              })}
            </View>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              keyboardType="email-address"
              placeholder="you@example.com"
            />
            <Field
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
              placeholder="At least 6 characters"
              onSubmitEditing={submit}
            />
            {message ? (
              <Txt variant="small" style={{ color: ok ? color.volt : color.danger }} accessibilityLiveRegion="polite">
                {message}
              </Txt>
            ) : null}
            <Button large label={mode === 'in' ? 'Sign in' : 'Create account'} onPress={submit} busy={busy} />
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  content: { flexGrow: 1, justifyContent: 'space-between', gap: space.xxxl, paddingVertical: space.xl, width: '100%', maxWidth: 520, alignSelf: 'center' },
  top: { marginTop: space.xxl, gap: space.lg },
  badge: {
    width: 72,
    height: 72,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  word: { fontFamily: font.numeral, fontSize: 52, lineHeight: 56, color: color.text, letterSpacing: -1.5 },
  form: { gap: space.lg },
  tabs: { flexDirection: 'row', backgroundColor: color.surface, borderRadius: radius.pill, padding: 4 },
  tab: { flex: 1, minHeight: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: color.raised },
  tabText: { fontFamily: font.bodySemi, fontSize: size.small, color: color.text3 },
});

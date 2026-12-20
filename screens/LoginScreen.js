import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TextInput, TouchableOpacity, 
  KeyboardAvoidingView, Platform, Alert 
} from 'react-native';
import { supabase } from '../lib/supabase';

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  async function signInWithEmail() {
    if (email.trim() === '' || password === '') {
      return Alert.alert('Error', 'Please enter email and password.');
    }

    setLoading(true);
    const { data: { user }, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password: password,
    });

    if (error) {
      Alert.alert('Login Failed', error.message);
      setLoading(false);
      return;
    }

    if (user) {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role, is_approved, is_suspended, account_type')
        .eq('id', user.id)
        .maybeSingle();

      if (profileError) {
        Alert.alert('Error fetching profile', profileError.message);
        setLoading(false);
        return;
      }

      if (profile?.is_suspended) {
        await supabase.auth.signOut();
        Alert.alert('Account Suspended', 'Your account has been suspended due to policy violations.');
        setLoading(false);
        return;
      }

      if (profile && profile.is_approved === false) {
        navigation.navigate('PendingApproval');
      } else if (profile && profile.role) {
        navigation.navigate('Home');
      } else {
        navigation.navigate('RoleSelection');
      }
    }
    setLoading(false);
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.content}>
        <Text style={styles.title}>Welcome Back!</Text>
        <Text style={styles.subtitle}>Login to continue</Text>

        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            placeholder="University Email"
            placeholderTextColor="#94a3b8"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <View style={styles.passwordRow}>
            <TextInput
              style={styles.passwordInput}
              placeholder="Password"
              placeholderTextColor="#94a3b8"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
            />
            <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPassword(!showPassword)}>
              <Text style={{ fontSize: 20 }}>{showPassword ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity 
            onPress={() => navigation.navigate('ForgotPassword')} 
            style={styles.forgotBtn}
          >
            <Text style={styles.forgotText}>Forgot Password?</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.loginButton} onPress={signInWithEmail} disabled={loading}>
          <Text style={styles.loginButtonText}>{loading ? 'Logging in...' : 'Login'}</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.navigate('SignUp')} style={styles.linkBtn}>
          <Text style={styles.linkText}>Don't have an account? Sign Up</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, width: '100%' },
  title: { fontSize: 32, fontWeight: 'bold', color: '#1e3a8a', marginBottom: 10 },
  subtitle: { fontSize: 16, color: '#6b7280', marginBottom: 40 },
  inputContainer: { width: '100%', marginBottom: 20 },
  input: { 
    backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e5e7eb', 
    padding: 15, borderRadius: 10, marginBottom: 15, fontSize: 16, color: '#1e293b' 
  },
  passwordRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff',
    borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, paddingRight: 10, marginBottom: 8,
  },
  passwordInput: { flex: 1, padding: 15, fontSize: 16, color: '#1e293b' },
  eyeBtn: { padding: 6 },
  forgotBtn: { alignSelf: 'flex-end', marginTop: 4, marginBottom: 10 },
  forgotText: { color: '#8b5cf6', fontSize: 14, fontWeight: 'bold' },
  loginButton: { backgroundColor: '#1e3a8a', paddingVertical: 15, borderRadius: 10, width: '100%', alignItems: 'center' },
  loginButtonText: { color: '#ffffff', fontSize: 18, fontWeight: 'bold' },
  linkBtn: { marginTop: 20 },
  linkText: { color: '#3b82f6', fontSize: 16 },
});
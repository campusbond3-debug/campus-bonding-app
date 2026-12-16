import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TextInput, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, ScrollView, Modal, FlatList, KeyboardAvoidingView 
} from 'react-native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';

const YEARS = Array.from({ length: 30 }, (_, i) => new Date().getFullYear() - i);

export default function SignUpScreen({ navigation }) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  // ধাপ ১: পরিচয় ও রোল
  const [accountType, setAccountType] = useState('student');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [country, setCountry] = useState('Bangladesh');

  // ধাপ ২: একাডেমিক তথ্য
  const [universities, setUniversities] = useState([]);
  const [selectedUni, setSelectedUni] = useState(null);
  const [uniModalVisible, setUniModalVisible] = useState(false);
  const [uniSearch, setUniSearch] = useState('');
  const [faculty, setFaculty] = useState('');
  const [department, setDepartment] = useState('');
  const [admissionYear, setAdmissionYear] = useState(new Date().getFullYear());
  const [degreeYears, setDegreeYears] = useState(4);
  const [semMonths, setSemMonths] = useState(6);
  const [gradYear, setGradYear] = useState(new Date().getFullYear());
  const [designation, setDesignation] = useState('');
  const [joiningYear, setJoiningYear] = useState(new Date().getFullYear());

  // ধাপ ৩: ইমেইল ও পাসওয়ার্ড
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [domainVerified, setDomainVerified] = useState(false);

  // ধাপ ৪: শর্ত ও প্রতিশ্রুতি
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [antiRaggingAccepted, setAntiRaggingAccepted] = useState(false);

  useEffect(() => {
    fetchUniversities();
  }, []);

  async function fetchUniversities() {
    try {
      const { data, error } = await supabase
        .from('universities')
        .select('id, name, short_name, type, email_verification_available')
        .order('name', { ascending: true });

      if (error) {
        console.log('Error fetching universities:', error.message);
      } else if (data) {
        setUniversities(data);
      }
    } catch (e) {
      console.log('Catch error fetching universities:', e.message);
    }
  }

  const previewStatus = calculateAcademicStatus({
    account_type: accountType,
    admission_year: admissionYear,
    degree_duration_years: degreeYears,
    semester_duration_months: semMonths
  });

  // ইমেইল ডোমেইন ভেরিফিকেশন (সাবডোমেইন ও মাল্টি-ডোমেইন সাপোর্টসহ)
  async function verifyEmailDomain() {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      return Alert.alert('Invalid Email', 'Please enter a valid email address.');
    }

    if (!selectedUni) {
      return Alert.alert('University Required', 'Please go back to Step 2 and select your university first.');
    }

    const emailDomain = cleanEmail.split('@')[1];
    setLoading(true);

    try {
      const { data: allDomains, error } = await supabase
        .from('university_domains')
        .select('university_id, domain, universities(name)');

      if (error) throw error;

      // রুট ডোমেইন অথবা সাবডোমেইন (যেমন: student.du.ac.bd) দুটোই ম্যাচ করবে
      const matched = (allDomains || [])
        .filter((d) => {
          const dom = d.domain.toLowerCase();
          return emailDomain === dom || emailDomain.endsWith('.' + dom);
        })
        .sort((a, b) => b.domain.length - a.domain.length)[0];

      if (!matched) {
        setDomainVerified(false);
        Alert.alert(
          'Not Recognized ❌',
          `"@${emailDomain}" ডোমেইনটি স্বীকৃত UGC বিশ্ববিদ্যালয়ের অফিসিয়াল ডোমেইনের সাথে মেলেনি। অনুগ্রহ করে আপনার বিশ্ববিদ্যালয়ের অফিসিয়াল ইমেইল ব্যবহার করুন।`
        );
      } else if (matched.university_id !== selectedUni.id) {
        setDomainVerified(false);
        const actualUniName = matched.universities?.name || 'অন্য একটি বিশ্ববিদ্যালয়';
        Alert.alert(
          'University Mismatch ❌',
          `আপনি Step 2-এ "${selectedUni.name}" সিলেক্ট করেছেন, কিন্তু এই ইমেইলটি "${actualUniName}"-এর ডোমেইনের (@${emailDomain})।\n\nঅনুগ্রহ করে আপনার নির্বাচিত বিশ্ববিদ্যালয়েরই অফিসিয়াল ইমেইল দিন, অথবা Step 2-এ গিয়ে বিশ্ববিদ্যালয় পরিবর্তন করুন।`
        );
      } else {
        setDomainVerified(true);
        Alert.alert(
          'Domain Verified ✅',
          `Recognized as ${matched.universities?.name || selectedUni.name}`
        );
      }
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleNextStep() {
    if (step === 1) {
      if (fullName.trim().length < 3) return Alert.alert('Error', 'Please enter your full name.');
      if (username.trim().length < 3) return Alert.alert('Error', 'Username must be at least 3 characters.');
      setStep(2);
    } else if (step === 2) {
      if (!selectedUni) return Alert.alert('Error', 'Please select your university.');
      if (faculty.trim() === '' || department.trim() === '') {
        return Alert.alert('Error', 'Please enter faculty and department.');
      }
      if ((accountType === 'teacher' || accountType === 'ta') && designation.trim() === '') {
        return Alert.alert('Error', 'Please enter your designation.');
      }
      setStep(3);
    } else if (step === 3) {
      if (!domainVerified) {
        return Alert.alert('Verify Required', 'Please verify your official university email first.');
      }
      if (password.length < 6) return Alert.alert('Weak Password', 'Password must be at least 6 characters.');
      if (password !== confirmPassword) return Alert.alert('Mismatch', 'Passwords do not match.');
      setStep(4);
    }
  }

  async function handleRegister() {
    if (!termsAccepted || !antiRaggingAccepted) {
      return Alert.alert('Agreement Required', 'Please accept the Terms and Anti-Ragging Pledge.');
    }

    setLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const cleanUsername = username.trim().toLowerCase();

      // ১. Auth-এ ইউজার তৈরি
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password: password,
      });

      if (signUpError) throw signUpError;

      let user = signUpData.user;
      let session = signUpData.session;

      // Confirm email Off থাকলেও সেশন না আসলে সরাসরি লগইন নিশ্চিত করা
      if (!session) {
        const { data: loginData, error: loginError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: password,
        });
        if (loginError) throw loginError;
        user = loginData.user;
        session = loginData.session;
      }

      if (!user) throw new Error('User could not be created.');

      // ২. প্রোফাইল তৈরি
      const profilePayload = {
        id: user.id,
        email: cleanEmail,
        full_name: fullName.trim(),
        username: cleanUsername,
        country: country.trim(),
        university_id: selectedUni.id,
        faculty: faculty.trim(),
        department: department.trim(),
        account_type: accountType,
        admission_year: accountType === 'student' ? admissionYear : null,
        degree_duration_years: accountType === 'student' ? degreeYears : null,
        semester_duration_months: accountType === 'student' ? semMonths : null,
        grad_year: accountType === 'alumni' ? gradYear : null,
        designation:
          accountType === 'teacher' || accountType === 'ta' ? designation.trim() : null,
        joining_year:
          accountType === 'teacher' || accountType === 'ta' ? joiningYear : null,
        terms_accepted: true,
        anti_ragging_accepted: true,
      };

      const { error: profileError } = await supabase
        .from('profiles')
        .insert([profilePayload]);

      if (profileError) {
        if (profileError.code === '23505') {
          throw new Error('This username or email is already taken. Please choose another one.');
        }
        throw profileError;
      }

      const needsApproval = accountType === 'teacher' || accountType === 'ta';

      Alert.alert('Success 🎉', 'Your account has been created successfully!');

      navigation.reset({
        index: 0,
        routes: [{ name: needsApproval ? 'PendingApproval' : 'Home' }],
      });
    } catch (error) {
      Alert.alert('Registration Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  const filteredUnis = universities.filter((u) => {
    const q = uniSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      (u.short_name && u.short_name.toLowerCase().includes(q))
    );
  });

  const selectedUniDisplay = selectedUni
    ? `${selectedUni.name}${selectedUni.short_name ? ` (${selectedUni.short_name})` : ''}`
    : 'Select your university...';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => (step > 1 ? setStep(step - 1) : navigation.goBack())}
          style={styles.backBtn}
        >
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Sign Up ({step}/4)</Text>
        <View style={{ width: 50 }} />
      </View>

      <View style={styles.progressBarBg}>
        <View style={[styles.progressBarFill, { width: `${(step / 4) * 100}%` }]} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          style={styles.form}
          contentContainerStyle={{ paddingBottom: 140 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ================= ধাপ ১: পরিচয় ও রোল ================= */}
          {step === 1 && (
            <View>
              <Text style={styles.stepTitle}>Who are you?</Text>
              <Text style={styles.label}>Select Account Type *</Text>
              <View style={styles.grid}>
                {[
                  { key: 'student', label: '🎓 Student' },
                  { key: 'alumni', label: '🎓 Alumni' },
                  { key: 'ta', label: '🧑‍🏫 TA / Fellow' },
                  { key: 'teacher', label: '👨‍🏫 Teacher' },
                ].map((item) => (
                  <TouchableOpacity
                    key={item.key}
                    style={[
                      styles.typeCard,
                      accountType === item.key && styles.typeCardActive,
                    ]}
                    onPress={() => setAccountType(item.key)}
                  >
                    <Text
                      style={[
                        styles.typeText,
                        accountType === item.key && styles.typeTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {(accountType === 'teacher' || accountType === 'ta') && (
                <Text style={styles.warningNote}>
                  ⚠️ Teacher / TA accounts require admin approval after registration.
                </Text>
              )}

              <Text style={styles.label}>Full Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Hasan Mahmud"
                placeholderTextColor="#94a3b8"
                value={fullName}
                onChangeText={setFullName}
              />

              <Text style={styles.label}>Username *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. hasan23"
                placeholderTextColor="#94a3b8"
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
              />

              <Text style={styles.label}>Country *</Text>
              <TextInput
                style={styles.input}
                placeholder="Bangladesh"
                placeholderTextColor="#94a3b8"
                value={country}
                onChangeText={setCountry}
              />

              <TouchableOpacity style={styles.nextBtn} onPress={handleNextStep}>
                <Text style={styles.nextBtnText}>Next: Academic Info →</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ================= ধাপ ২: একাডেমিক তথ্য ================= */}
          {step === 2 && (
            <View>
              <Text style={styles.stepTitle}>Academic Information</Text>

              <Text style={styles.label}>University *</Text>
              <TouchableOpacity
                style={styles.pickerBtn}
                onPress={() => setUniModalVisible(true)}
              >
                <Text style={styles.pickerText}>{selectedUniDisplay}</Text>
              </TouchableOpacity>

              <Text style={styles.label}>Faculty *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Science / Business Studies"
                placeholderTextColor="#94a3b8"
                value={faculty}
                onChangeText={setFaculty}
              />

              <Text style={styles.label}>Department *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Computer Science & Engineering"
                placeholderTextColor="#94a3b8"
                value={department}
                onChangeText={setDepartment}
              />

              {accountType === 'student' && (
                <>
                  <Text style={styles.label}>Admission Year / Session *</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                    {YEARS.slice(0, 12).map((y) => (
                      <TouchableOpacity
                        key={y}
                        style={[styles.chip, admissionYear === y && styles.chipActive]}
                        onPress={() => setAdmissionYear(y)}
                      >
                        <Text style={[styles.chipText, admissionYear === y && styles.chipTextActive]}>
                          {y}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  <Text style={styles.label}>Degree Duration *</Text>
                  <View style={styles.row}>
                    {[4, 5, 6].map((y) => (
                      <TouchableOpacity
                        key={y}
                        style={[styles.chip, degreeYears === y && styles.chipActive]}
                        onPress={() => setDegreeYears(y)}
                      >
                        <Text style={[styles.chipText, degreeYears === y && styles.chipTextActive]}>
                          {y} Years
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.label}>Semester Duration *</Text>
                  <View style={styles.row}>
                    {[{ m: 4, l: '4 Months (Tri)' }, { m: 6, l: '6 Months (Sem)' }].map((item) => (
                      <TouchableOpacity
                        key={item.m}
                        style={[styles.chip, semMonths === item.m && styles.chipActive]}
                        onPress={() => setSemMonths(item.m)}
                      >
                        <Text style={[styles.chipText, semMonths === item.m && styles.chipTextActive]}>
                          {item.l}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={[styles.previewBox, { backgroundColor: previewStatus.badgeBg }]}>
                    <Text style={[styles.previewBadge, { color: previewStatus.badgeColor }]}>
                      {previewStatus.badgeLabel}
                    </Text>
                    <Text style={styles.previewSub}>
                      Current: Year {previewStatus.currentYear}, Semester {previewStatus.currentSemester}
                    </Text>
                  </View>
                </>
              )}

              {accountType === 'alumni' && (
                <>
                  <Text style={styles.label}>Graduation Year *</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {YEARS.slice(0, 15).map((y) => (
                      <TouchableOpacity
                        key={y}
                        style={[styles.chip, gradYear === y && styles.chipActive]}
                        onPress={() => setGradYear(y)}
                      >
                        <Text style={[styles.chipText, gradYear === y && styles.chipTextActive]}>
                          {y}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </>
              )}

              {(accountType === 'teacher' || accountType === 'ta') && (
                <>
                  <Text style={styles.label}>Designation *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Lecturer / Assistant Professor"
                    placeholderTextColor="#94a3b8"
                    value={designation}
                    onChangeText={setDesignation}
                  />
                  <Text style={styles.label}>Joining Year</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {YEARS.slice(0, 20).map((y) => (
                      <TouchableOpacity
                        key={y}
                        style={[styles.chip, joiningYear === y && styles.chipActive]}
                        onPress={() => setJoiningYear(y)}
                      >
                        <Text style={[styles.chipText, joiningYear === y && styles.chipTextActive]}>
                          {y}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </>
              )}

              <TouchableOpacity style={styles.nextBtn} onPress={handleNextStep}>
                <Text style={styles.nextBtnText}>Next: Email Verification →</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ================= ধাপ ৩: ইমেইল ও পাসওয়ার্ড ================= */}
          {step === 3 && (
            <View>
              <Text style={styles.stepTitle}>Official Email & Security</Text>

              {selectedUni && (
                <View style={styles.selectedUniBanner}>
                  <Text style={styles.selectedUniBannerText}>
                    Selected University: {selectedUniDisplay}
                  </Text>
                  {selectedUni.email_verification_available === false && (
                    <Text style={{ color: '#b45309', fontSize: 12, marginTop: 4 }}>
                      ⚠️ এই বিশ্ববিদ্যালয়ের অফিসিয়াল ইমেইল ডোমেইন এখনো তালিকায় যুক্ত হয়নি।
                    </Text>
                  )}
                </View>
              )}

              <Text style={styles.label}>University Official Email *</Text>
              <TextInput
                style={styles.input}
                placeholder="yourname@university.edu.bd"
                placeholderTextColor="#94a3b8"
                value={email}
                onChangeText={(t) => {
                  setEmail(t);
                  setDomainVerified(false);
                }}
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <TouchableOpacity
                style={styles.verifyBtn}
                onPress={verifyEmailDomain}
                disabled={loading}
              >
                <Text style={styles.verifyBtnText}>
                  {domainVerified ? '✅ Domain Verified' : 'Verify University Domain'}
                </Text>
              </TouchableOpacity>

              <Text style={styles.label}>Password *</Text>
              <TextInput
                style={styles.input}
                placeholder="Min 6 characters"
                placeholderTextColor="#94a3b8"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />

              <Text style={styles.label}>Confirm Password *</Text>
              <TextInput
                style={styles.input}
                placeholder="Re-enter password"
                placeholderTextColor="#94a3b8"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
              />

              <TouchableOpacity style={styles.nextBtn} onPress={handleNextStep}>
                <Text style={styles.nextBtnText}>Next: Terms & Pledge →</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ================= ধাপ ৪: শর্ত ও প্রতিশ্রুতি ================= */}
          {step === 4 && (
            <View>
              <Text style={styles.stepTitle}>Terms & Anti-Ragging Pledge</Text>

              <View style={styles.termsBox}>
                <Text style={styles.termsText}>
                  🚫 <Text style={{ fontWeight: 'bold' }}>Zero Tolerance Against Ragging:</Text>{' '}
                  র‍্যাগিং, মানসিক বা শারীরিক হয়রানি, ব্ল্যাকমেইলিং এবং জুনিয়রদের দিয়ে জোরপূর্বক কাজ
                  করানো একটি আইনত দণ্ডনীয় অপরাধ।{'\n\n'}
                  🔒 <Text style={{ fontWeight: 'bold' }}>Privacy:</Text> আপনার অফিসিয়াল ইমেইল ও
                  পরিচয় কখনো পাবলিকলি দেখানো হবে না।{'\n\n'}
                  ⚖️ <Text style={{ fontWeight: 'bold' }}>Action:</Text> কোনো হয়রানি বা র‍্যাগিংয়ের
                  প্রমাণ পেলে অ্যাকাউন্ট স্থায়ীভাবে ব্যান করা হবে এবং প্রয়োজন হলে বিশ্ববিদ্যালয়
                  প্রশাসনকে জানানো হবে।
                </Text>
              </View>

              <TouchableOpacity
                style={styles.checkRow}
                onPress={() => setTermsAccepted(!termsAccepted)}
              >
                <Text style={styles.checkIcon}>{termsAccepted ? '☑️' : '⬜'}</Text>
                <Text style={styles.checkText}>
                  I agree to the Terms of Service & Privacy Policy.
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.checkRow}
                onPress={() => setAntiRaggingAccepted(!antiRaggingAccepted)}
              >
                <Text style={styles.checkIcon}>{antiRaggingAccepted ? '☑️' : '⬜'}</Text>
                <Text style={styles.checkText}>
                  I solemnly pledge not to engage in any form of ragging or harassment.
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.registerBtn}
                onPress={handleRegister}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.registerBtnText}>Complete Registration</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* University Selection Modal */}
      <Modal
        visible={uniModalVisible}
        animationType="slide"
        onRequestClose={() => setUniModalVisible(false)}
      >
        <SafeAreaView
          style={{
            flex: 1,
            backgroundColor: '#ffffff',
            paddingTop: Platform.OS === 'android' ? 30 : 0,
          }}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Select University</Text>
            <TouchableOpacity onPress={() => setUniModalVisible(false)}>
              <Text style={{ fontSize: 18, color: '#8b5cf6', fontWeight: 'bold' }}>Close</Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={[styles.input, { margin: 15 }]}
            placeholder="Search university name or short name..."
            placeholderTextColor="#94a3b8"
            value={uniSearch}
            onChangeText={setUniSearch}
            autoCapitalize="none"
          />
          <FlatList
            data={filteredUnis}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <Text style={{ textAlign: 'center', marginTop: 30, color: '#64748b' }}>
                No university found.
              </Text>
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.uniItem}
                onPress={() => {
                  setSelectedUni(item);
                  setDomainVerified(false);
                  setUniModalVisible(false);
                }}
              >
                <Text style={styles.uniName}>
                  {item.name}
                  {item.short_name ? ` (${item.short_name})` : ''}
                </Text>
                <Text style={styles.uniType}>{item.type.toUpperCase()}</Text>
              </TouchableOpacity>
            )}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  progressBarBg: { height: 4, backgroundColor: '#e2e8f0' },
  progressBarFill: { height: 4, backgroundColor: '#8b5cf6' },
  form: { flex: 1, padding: 20 },
  stepTitle: { fontSize: 22, fontWeight: 'bold', color: '#1e293b', marginBottom: 20 },
  label: { fontSize: 14, fontWeight: 'bold', color: '#475569', marginBottom: 8, marginTop: 15 },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 15,
    fontSize: 15,
    color: '#1e293b',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  typeCard: {
    width: '48%',
    padding: 15,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#fff',
    alignItems: 'center',
    marginBottom: 10,
  },
  typeCardActive: { backgroundColor: '#8b5cf6', borderColor: '#8b5cf6' },
  typeText: { fontSize: 14, fontWeight: 'bold', color: '#475569' },
  typeTextActive: { color: '#fff' },
  warningNote: {
    fontSize: 12,
    color: '#b45309',
    backgroundColor: '#fef3c7',
    padding: 10,
    borderRadius: 8,
    marginTop: 5,
  },
  pickerBtn: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 15,
  },
  pickerText: { fontSize: 15, color: '#1e293b' },
  chip: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chipActive: { backgroundColor: '#8b5cf6', borderColor: '#8b5cf6' },
  chipText: { color: '#475569', fontWeight: '500' },
  chipTextActive: { color: '#fff', fontWeight: 'bold' },
  row: { flexDirection: 'row', marginBottom: 10 },
  previewBox: { padding: 15, borderRadius: 12, marginTop: 15, alignItems: 'center' },
  previewBadge: { fontSize: 18, fontWeight: 'bold' },
  previewSub: { fontSize: 13, color: '#475569', marginTop: 4 },
  selectedUniBanner: {
    backgroundColor: '#e0e7ff',
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  selectedUniBannerText: {
    color: '#3730a3',
    fontWeight: 'bold',
    fontSize: 13,
  },
  verifyBtn: {
    backgroundColor: '#e0e7ff',
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  verifyBtnText: { color: '#4338ca', fontWeight: 'bold' },
  termsBox: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 20,
  },
  termsText: { fontSize: 14, color: '#475569', lineHeight: 22 },
  checkRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  checkIcon: { fontSize: 22, marginRight: 10 },
  checkText: { flex: 1, fontSize: 14, color: '#1e293b' },
  nextBtn: {
    backgroundColor: '#8b5cf6',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 30,
    marginBottom: 30,
  },
  nextBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  registerBtn: {
    backgroundColor: '#10b981',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 30,
  },
  registerBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  uniItem: { padding: 15, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  uniName: { fontSize: 15, fontWeight: 'bold', color: '#1e293b' },
  uniType: { fontSize: 11, color: '#64748b', marginTop: 2 },
});
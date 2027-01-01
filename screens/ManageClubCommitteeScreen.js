import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, Modal, TextInput, ScrollView,
  Linking, Share
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';

const ROLES = [
  { key: 'advisor', label: '👨‍🏫 Advisor' },
  { key: 'president', label: '👑 President' },
  { key: 'general_secretary', label: '📝 General Secretary' },
  { key: 'committee', label: '🛡️ Committee Member' },
  { key: 'member', label: '👤 General Member' },
];

export default function ManageClubCommitteeScreen({ route, navigation }) {
  const { club } = route.params;
  const [members, setMembers] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [myProfile, setMyProfile] = useState(null);

  const [roleModalVisible, setRoleModalVisible] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);

  const [addModalVisible, setAddModalVisible] = useState(false);
  const [addRoleTarget, setAddRoleTarget] = useState('advisor');
  const [addTab, setAddTab] = useState('existing');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useFocusEffect(
    React.useCallback(() => {
      fetchData();
    }, [])
  );

  async function fetchData() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setCurrentUserId(user.id);
        const { data: profile } = await supabase
          .from('profiles')
          .select('is_admin, is_super_admin, moderator_university_id')
          .eq('id', user.id)
          .single();
        setMyProfile(profile || null);
      }

      const { data: membersData, error } = await supabase
        .from('club_members')
        .select(`
          *,
          user:user_id (
            full_name, username, email, faculty, department, account_type, role,
            academic_badge, admission_year, degree_duration_years, semester_duration_months,
            avatar_url
          )
        `)
        .eq('club_id', club.id)
        .eq('status', 'approved')
        .order('created_at', { ascending: true });

      if (error) throw error;
      setMembers(membersData || []);

      const { data: invitesData } = await supabase
        .from('club_advisor_invites')
        .select('*')
        .eq('club_id', club.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      setPendingInvites(invitesData || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  // Permissions
  const isSuper = !!myProfile?.is_super_admin;
  const isModerator = !!myProfile?.is_admin && !isSuper;
  const isCreator = club.created_by === currentUserId;
  const myMember = members.find((m) => m.user_id === currentUserId);
  const myClubRole = (myMember?.role || '').toLowerCase();

  const canAssignAllRoles = isSuper || isCreator || ['advisor', 'president'].includes(myClubRole);
  const allowedRoleOptions = canAssignAllRoles
    ? ROLES
    : ROLES.filter((r) => ['advisor', 'president'].includes(r.key));

  // ===== 📤 EXPORT MEMBERS =====
  async function exportMembers() {
    if (!members || members.length === 0) {
      return Alert.alert('No Members', 'There are no approved members to export yet.');
    }

    const roleOrder = ['advisor', 'president', 'general_secretary', 'committee', 'member'];
    const roleLabels = {
      advisor: '👨‍🏫 Advisor',
      president: '👑 President',
      general_secretary: '📝 General Secretary',
      committee: '🛡️ Committee Member',
      member: '👤 Member',
    };

    const sorted = [...members].sort((a, b) => {
      const ra = roleOrder.indexOf((a.role || 'member').toLowerCase());
      const rb = roleOrder.indexOf((b.role || 'member').toLowerCase());
      return ra - rb;
    });

    const committee = sorted.filter(m => (m.role || 'member').toLowerCase() !== 'member');
    const general = sorted.filter(m => (m.role || 'member').toLowerCase() === 'member');

    const formatMember = (m, index) => {
      const u = m.user || {};
      const name = u.full_name || u.username || 'Unknown';
      const username = u.username ? ` (@${u.username})` : '';
      const roleKey = (m.role || 'member').toLowerCase();
      const rolePrefix = roleKey !== 'member' ? `${roleLabels[roleKey] || '👤 Member'} — ` : '';
      const badge = calculateAcademicStatus(u);
      const faculty = u.department || u.faculty || u.account_type || 'N/A';
      const batch = u.admission_year ? `Batch ${u.admission_year}` : '';
      const badgeStr = badge?.badgeLabel || '';
      const details = [faculty, batch, badgeStr].filter(Boolean).join(' • ');
      return `${index}. ${rolePrefix}${name}${username}\n   📚 ${details}`;
    };

    let text = `🏛️ ${club.name} — Member Directory\n`;
    text += `📅 Exported: ${new Date().toLocaleDateString()}\n`;
    text += `👥 Total Approved Members: ${members.length}\n\n`;

    if (committee.length > 0) {
      text += `🛡️ COMMITTEE & ADVISORS (${committee.length})\n`;
      committee.forEach((m, i) => { text += formatMember(m, i + 1) + '\n'; });
      text += `\n`;
    }

    if (general.length > 0) {
      text += `👥 GENERAL MEMBERS (${general.length})\n`;
      general.forEach((m, i) => { text += formatMember(m, i + 1) + '\n'; });
      text += `\n`;
    }

    text += `— Exported via Campus Bonding`;

    try {
      await Share.share({
        title: `${club.name} — Member List`,
        message: text,
      });
    } catch (e) {
      Alert.alert('Share Error', e.message);
    }
  }

  function openAddModal(role) {
    setAddRoleTarget(role);
    resetAddForm();
    setAddModalVisible(true);
  }

  function resetAddForm() {
    setAddTab('existing');
    setSearchQuery('');
    setSearchResults([]);
    setEmailInput('');
    setNameInput('');
  }

  async function searchProfiles(q) {
    if (!q || q.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const term = q.trim();
      let query = supabase
        .from('profiles')
        .select('id, full_name, username, role, account_type, avatar_url, university_id, is_approved')
        .eq('university_id', club.university_id)
        .eq('is_approved', true)
        .eq('is_suspended', false)
        .or(`full_name.ilike.%${term}%,username.ilike.%${term}%,email.ilike.%${term}%`)
        .limit(20);

      if (currentUserId) query = query.neq('id', currentUserId);

      const { data, error } = await query;
      if (error) throw error;
      setSearchResults(data || []);
    } catch (e) {
      console.log('Search error:', e.message);
    } finally {
      setSearching(false);
    }
  }

  async function assignExistingRole(targetUser) {
    try {
      setSubmitting(true);
      const role = addRoleTarget;
      const existing = members.find((m) => m.user_id === targetUser.id);

      if (existing && existing.role === role) {
        Alert.alert('Already Assigned', `This user is already ${role === 'president' ? 'President' : 'Advisor'}.`);
        setSubmitting(false);
        return;
      }

      if (existing) {
        const { error } = await supabase
          .from('club_members')
          .update({ role })
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('club_members')
          .insert([{
            club_id: club.id,
            user_id: targetUser.id,
            role,
            status: 'approved',
          }]);
        if (error) throw error;
      }

      Alert.alert(
        `${role === 'president' ? 'President' : 'Advisor'} Assigned ✅`,
        `${targetUser.full_name || targetUser.username} is now ${role === 'president' ? 'President' : 'Advisor'}.`
      );
      setAddModalVisible(false);
      resetAddForm();
      fetchData();
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function inviteByEmail() {
    const email = emailInput.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return Alert.alert('Invalid Email', 'Please enter a valid email address.');
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.rpc('invite_or_assign_club_role', {
        p_club_id: club.id,
        p_email: email,
        p_role: addRoleTarget,
        p_name: nameInput.trim() || null,
      });
      if (error) throw error;

      setAddModalVisible(false);
      resetAddForm();

      if (data?.status === 'linked') {
        Alert.alert('Assigned ✅', `Existing user with this email has been assigned as ${addRoleTarget === 'president' ? 'President' : 'Advisor'}.`);
        fetchData();
      } else {
        const inv = {
          email,
          full_name: nameInput.trim() || null,
          role: addRoleTarget,
        };
        fetchData();
        Alert.alert(
          'Invitation Created 📧',
          `Invitation for ${email} as ${addRoleTarget === 'president' ? 'President' : 'Advisor'} is ready. You can send it via email app or share via any app.`,
          [
            { text: 'Later', style: 'cancel' },
            { text: '📤 Share', onPress: () => shareInvite(inv) },
            { text: '📧 Send Email', onPress: () => sendInviteEmail(inv) },
          ]
        );
      }
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function sendInviteEmail(inv) {
    const roleLabel = inv.role === 'president' ? 'President' : 'Advisor';
    const subject = `Invitation: ${club.name} - ${roleLabel}`;
    const body = `Hello ${inv.full_name || ''},\n\nYou have been invited to join "${club.name}" as ${roleLabel} on Campus Bonding.\n\nPlease sign up or login using this email (${inv.email}) to accept the invitation automatically.\n\nBest regards,\nCampus Bonding Team`;
    const url = `mailto:${inv.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) await Linking.openURL(url);
      else Alert.alert('Email App Not Found', 'No email app is available. Use Share instead.');
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function shareInvite(inv) {
    const roleLabel = inv.role === 'president' ? 'President' : 'Advisor';
    const msg = `📢 Invitation to join "${club.name}" as ${roleLabel} on Campus Bonding!\n\nEmail: ${inv.email}\nSign up with this email to automatically become ${roleLabel}.`;
    try {
      await Share.share({ message: msg });
    } catch (e) {
      console.log(e);
    }
  }

  async function cancelInvite(invite) {
    Alert.alert('Cancel Invitation', `Remove pending invitation for ${invite.email}?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('club_advisor_invites').delete().eq('id', invite.id);
          if (error) Alert.alert('Error', error.message);
          else fetchData();
        }
      }
    ]);
  }

  async function assignRole(memberId, newRole) {
    setRoleModalVisible(false);
    try {
      const { error } = await supabase
        .from('club_members')
        .update({ role: newRole })
        .eq('id', memberId);
      if (error) throw error;
      Alert.alert('Updated ✅', 'Role updated successfully.');
      fetchData();
    } catch (error) {
      Alert.alert('Error', error.message);
    }
  }

  async function removeMember(member) {
    Alert.alert(
      'Remove Member',
      `Remove ${member.user?.full_name || member.user?.username} from the club?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase.from('club_members').delete().eq('id', member.id);
            if (error) Alert.alert('Error', error.message);
            else fetchData();
          }
        }
      ]
    );
  }

  const advisors = members.filter((m) => (m.role || '').toLowerCase() === 'advisor');
  const presidents = members.filter((m) => (m.role || '').toLowerCase() === 'president');

  function renderMemberCard(item) {
    const u = item.user || {};
    const displayName = u.full_name || u.username || 'User';
    const roleObj = ROLES.find((r) => r.key === (item.role || 'member')) || ROLES[4];
    const isSelf = item.user_id === currentUserId;

    return (
      <View key={item.id} style={styles.card}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{displayName}{isSelf ? ' (You)' : ''}</Text>
          <Text style={styles.meta}>@{u.username || 'user'} • {u.faculty || u.account_type || ''}</Text>
          <Text style={styles.roleLabel}>{roleObj.label}</Text>
        </View>
        <View style={styles.actions}>
          {!isSelf && allowedRoleOptions.length > 0 && (
            <TouchableOpacity
              style={styles.roleBtn}
              onPress={() => { setSelectedMember(item); setRoleModalVisible(true); }}
            >
              <Text style={styles.roleBtnText}>Change Role</Text>
            </TouchableOpacity>
          )}
          {item.user_id !== club.created_by && !isSelf && (
            <TouchableOpacity style={styles.removeBtn} onPress={() => removeMember(item)}>
              <Text style={styles.removeBtnText}>Remove</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>Manage Committee</Text>
        <TouchableOpacity onPress={exportMembers} style={styles.exportHeaderBtn}>
          <Text style={styles.exportHeaderText}>📤</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Advisor Panel */}
        <View style={styles.advisorPanel}>
          <Text style={styles.advisorPanelTitle}>👨‍🏫 Advisor Panel</Text>
          {advisors.length === 0 ? (
            <Text style={styles.advisorEmpty}>No advisor assigned yet.</Text>
          ) : (
            advisors.map((a) => (
              <Text key={a.id} style={styles.advisorName}>
                {a.user?.full_name || a.user?.username}
                {a.user?.faculty ? ` • ${a.user.faculty}` : ''}
              </Text>
            ))
          )}
          <TouchableOpacity
            style={styles.addAdvisorBtn}
            onPress={() => openAddModal('advisor')}
          >
            <Text style={styles.addAdvisorBtnText}>➕ Assign / Invite Advisor</Text>
          </TouchableOpacity>
        </View>

        {/* President Panel */}
        <View style={styles.presidentPanel}>
          <Text style={styles.presidentPanelTitle}>👑 President Panel</Text>
          {presidents.length === 0 ? (
            <Text style={styles.presidentEmpty}>No president assigned yet.</Text>
          ) : (
            presidents.map((p) => (
              <Text key={p.id} style={styles.presidentName}>
                {p.user?.full_name || p.user?.username}
                {p.user?.faculty ? ` • ${p.user.faculty}` : ''}
              </Text>
            ))
          )}
          <TouchableOpacity
            style={styles.addPresidentBtn}
            onPress={() => openAddModal('president')}
          >
            <Text style={styles.addPresidentBtnText}>➕ Assign / Invite President</Text>
          </TouchableOpacity>
        </View>

        {/* Pending Invites */}
        {pendingInvites.length > 0 && (
          <View style={styles.invitesBox}>
            <Text style={styles.invitesTitle}>⏳ Pending Invitations</Text>
            {pendingInvites.map((inv) => (
              <View key={inv.id} style={styles.inviteRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, color: '#475569', fontWeight: 'bold' }}>
                    {inv.role === 'president' ? '👑 President' : '👨‍🏫 Advisor'}
                  </Text>
                  <Text style={{ fontSize: 13, color: '#475569' }}>
                    📧 {inv.email}{inv.full_name ? ` (${inv.full_name})` : ''}
                  </Text>
                  <View style={{ flexDirection: 'row', marginTop: 6 }}>
                    <TouchableOpacity
                      style={styles.inviteActionBtn}
                      onPress={() => sendInviteEmail(inv)}
                    >
                      <Text style={styles.inviteActionText}>📧 Email</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.inviteActionBtn}
                      onPress={() => shareInvite(inv)}
                    >
                      <Text style={styles.inviteActionText}>📤 Share</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.inviteActionBtn, { backgroundColor: '#fee2e2', borderColor: '#fecaca' }]}
                      onPress={() => cancelInvite(inv)}
                    >
                      <Text style={[styles.inviteActionText, { color: '#dc2626' }]}>✕ Cancel</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Export Members Button */}
        <TouchableOpacity style={styles.exportBtn} onPress={exportMembers}>
          <Text style={styles.exportBtnText}>📤 Export Members List (Share)</Text>
        </TouchableOpacity>

        {/* Members List */}
        <Text style={styles.sectionTitle}>👥 Club Members ({members.length})</Text>
        {members.length === 0 ? (
          <Text style={styles.emptyText}>No approved members yet.</Text>
        ) : (
          members.map((m) => renderMemberCard(m))
        )}
      </ScrollView>

      {/* Role Picker Modal */}
      <Modal
        visible={roleModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setRoleModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Assign Role</Text>
            <Text style={styles.modalSubtitle}>
              {selectedMember?.user?.full_name || selectedMember?.user?.username}
            </Text>

            {allowedRoleOptions.map((r) => (
              <TouchableOpacity
                key={r.key}
                style={[
                  styles.roleOption,
                  selectedMember?.role === r.key && styles.roleOptionActive,
                ]}
                onPress={() => assignRole(selectedMember.id, r.key)}
              >
                <Text
                  style={[
                    styles.roleOptionText,
                    selectedMember?.role === r.key && styles.roleOptionTextActive,
                  ]}
                >
                  {r.label}
                </Text>
              </TouchableOpacity>
            ))}

            <TouchableOpacity style={styles.cancelBtn} onPress={() => setRoleModalVisible(false)}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Add Advisor / President Modal */}
      <Modal
        visible={addModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setAddModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>
              Assign / Invite {addRoleTarget === 'president' ? 'President' : 'Advisor'}
            </Text>

            <View style={styles.tabRow}>
              <TouchableOpacity
                style={[styles.tabBtn, addTab === 'existing' && styles.tabBtnActive]}
                onPress={() => setAddTab('existing')}
              >
                <Text style={[styles.tabText, addTab === 'existing' && styles.tabTextActive]}>
                  Search App Users
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabBtn, addTab === 'email' && styles.tabBtnActive]}
                onPress={() => setAddTab('email')}
              >
                <Text style={[styles.tabText, addTab === 'email' && styles.tabTextActive]}>
                  Invite by Email
                </Text>
              </TouchableOpacity>
            </View>

            {addTab === 'existing' ? (
              <View>
                <TextInput
                  style={styles.modalInput}
                  placeholder="Search by name, username, email..."
                  placeholderTextColor="#94a3b8"
                  value={searchQuery}
                  onChangeText={(t) => { setSearchQuery(t); searchProfiles(t); }}
                  autoCapitalize="none"
                />
                {searching && <ActivityIndicator size="small" color="#8b5cf6" style={{ marginTop: 10 }} />}
                <ScrollView style={{ maxHeight: 240, marginTop: 10 }}>
                  {searchResults.map((u) => (
                    <TouchableOpacity
                      key={u.id}
                      style={styles.resultRow}
                      onPress={() => assignExistingRole(u)}
                      disabled={submitting}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: 'bold', color: '#1e293b' }}>
                          {u.full_name || u.username}
                        </Text>
                        <Text style={{ fontSize: 12, color: '#64748b' }}>
                          @{u.username} • {u.role || u.account_type}
                        </Text>
                      </View>
                      <Text style={{ color: '#8b5cf6', fontWeight: 'bold' }}>
                        Assign as {addRoleTarget === 'president' ? 'President' : 'Advisor'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {!searching && searchQuery.length >= 2 && searchResults.length === 0 && (
                    <Text style={{ color: '#94a3b8', marginTop: 10 }}>
                      No matching app users found. Try "Invite by Email".
                    </Text>
                  )}
                </ScrollView>
              </View>
            ) : (
              <View>
                <TextInput
                  style={styles.modalInput}
                  placeholder={`${addRoleTarget === 'president' ? "President's" : "Advisor's"} email (personal or official)`}
                  placeholderTextColor="#94a3b8"
                  value={emailInput}
                  onChangeText={setEmailInput}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
                <TextInput
                  style={[styles.modalInput, { marginTop: 10 }]}
                  placeholder="Full Name (optional)"
                  placeholderTextColor="#94a3b8"
                  value={nameInput}
                  onChangeText={setNameInput}
                />
                <Text style={{ fontSize: 11, color: '#64748b', marginTop: 8, lineHeight: 16 }}>
                  If the email already belongs to an app user, they'll be assigned instantly. Otherwise, an invitation will be created and they'll become {addRoleTarget === 'president' ? 'President' : 'Advisor'} automatically after signing up with this email.
                </Text>
                <TouchableOpacity
                  style={styles.confirmBtn}
                  onPress={inviteByEmail}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.confirmBtnText}>Create Invitation</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => setAddModalVisible(false)}
            >
              <Text style={styles.cancelBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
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
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b', flex: 1, textAlign: 'center' },
  exportHeaderBtn: { padding: 5 },
  exportHeaderText: { fontSize: 20 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  advisorPanel: {
    backgroundColor: '#ede9fe',
    margin: 15,
    padding: 15,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#c4b5fd',
  },
  advisorPanelTitle: { fontSize: 15, fontWeight: 'bold', color: '#5b21b6', marginBottom: 8 },
  advisorEmpty: { fontSize: 13, color: '#6d28d9', fontStyle: 'italic' },
  advisorName: { fontSize: 14, fontWeight: 'bold', color: '#1e293b', marginBottom: 4 },
  addAdvisorBtn: {
    backgroundColor: '#8b5cf6',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  addAdvisorBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },

  presidentPanel: {
    backgroundColor: '#fef3c7',
    marginHorizontal: 15,
    marginBottom: 10,
    padding: 15,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  presidentPanelTitle: { fontSize: 15, fontWeight: 'bold', color: '#92400e', marginBottom: 8 },
  presidentEmpty: { fontSize: 13, color: '#b45309', fontStyle: 'italic' },
  presidentName: { fontSize: 14, fontWeight: 'bold', color: '#1e293b', marginBottom: 4 },
  addPresidentBtn: {
    backgroundColor: '#f59e0b',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  addPresidentBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },

  invitesBox: {
    backgroundColor: '#fef3c7',
    marginHorizontal: 15,
    marginBottom: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  invitesTitle: { fontSize: 13, fontWeight: 'bold', color: '#92400e', marginBottom: 6 },
  inviteRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#fde68a' },
  inviteActionBtn: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#fcd34d',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginRight: 6,
  },
  inviteActionText: { fontSize: 12, fontWeight: 'bold', color: '#92400e' },

  exportBtn: {
    backgroundColor: '#8b5cf6',
    marginHorizontal: 15,
    marginTop: 10,
    marginBottom: 6,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#8b5cf6',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  exportBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },

  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1e293b',
    marginHorizontal: 15,
    marginTop: 10,
    marginBottom: 8,
  },

  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    marginHorizontal: 15,
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  name: { fontSize: 15, fontWeight: 'bold', color: '#1e293b' },
  meta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  roleLabel: { fontSize: 12, color: '#6d28d9', fontWeight: 'bold', marginTop: 4 },
  actions: { alignItems: 'flex-end' },
  roleBtn: { backgroundColor: '#ede9fe', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, marginBottom: 6 },
  roleBtnText: { color: '#6d28d9', fontSize: 12, fontWeight: 'bold' },
  removeBtn: { backgroundColor: '#fee2e2', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  removeBtnText: { color: '#dc2626', fontSize: 12, fontWeight: 'bold' },
  emptyText: { textAlign: 'center', color: '#64748b', marginTop: 20, marginBottom: 20 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { width: '90%', backgroundColor: '#fff', borderRadius: 15, padding: 20, maxHeight: '85%' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b', marginBottom: 4 },
  modalSubtitle: { fontSize: 13, color: '#64748b', marginBottom: 12 },
  modalInput: {
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#1e293b',
    marginTop: 8,
  },

  tabRow: { flexDirection: 'row', marginBottom: 10 },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    marginHorizontal: 4,
  },
  tabBtnActive: { backgroundColor: '#ede9fe' },
  tabText: { fontSize: 13, fontWeight: 'bold', color: '#64748b' },
  tabTextActive: { color: '#6d28d9' },

  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },

  roleOption: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    marginBottom: 8,
  },
  roleOptionActive: { backgroundColor: '#8b5cf6' },
  roleOptionText: { fontSize: 14, fontWeight: 'bold', color: '#334155' },
  roleOptionTextActive: { color: '#fff' },

  confirmBtn: {
    backgroundColor: '#8b5cf6',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 14,
  },
  confirmBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },

  cancelBtn: { marginTop: 12, alignItems: 'center', paddingVertical: 10 },
  cancelBtnText: { color: '#64748b', fontWeight: 'bold' },
});
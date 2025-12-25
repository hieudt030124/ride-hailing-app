// mobile-app/screens/TripChatScreen.js
import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { connectSocket, emitEvent, onEvent, offEvent } from '../services/socket';

export default function TripChatScreen({ route, navigation }) {
  const { user, token, tripId, otherUser } = route.params || {};

  const [messages, setMessages] = useState([]); // [{tripId, senderId, senderRole, text, timestamp}]
  const [inputText, setInputText] = useState('');
  const [connecting, setConnecting] = useState(true);

  const flatListRef = useRef(null);

  const currentUserId = user?._id || user?.id;
  const currentRole = user?.role || 'unknown';

  /* ===========================
     CONNECT SOCKET + JOIN ROOM
     =========================== */
  useEffect(() => {
    if (!token || !tripId) return;

    // Kết nối socket (hoặc dùng socket đang có)
    connectSocket(token);

    // join room theo trip
    emitEvent('join_trip', { tripId });
    console.log('💬 Joined chat room trip:' + tripId);
    setConnecting(false);

    // Lắng nghe message từ server
    const handleIncomingMessage = (message) => {
      console.log('💬 [Client] Incoming message:', message);
      if (message.tripId !== tripId) return;

      setMessages((prev) => [...prev, message]);

      // Auto scroll xuống cuối
      if (flatListRef.current) {
        setTimeout(() => {
          flatListRef.current.scrollToEnd({ animated: true });
        }, 50);
      }
    };

    onEvent('trip_chat_message', handleIncomingMessage);
    // Debug: listen for server acknowledgement of joining room
    const onJoined = (payload) => {
      console.log('💬 [Client] joined_trip ack:', payload);
    };

    onEvent('joined_trip', onJoined);

    // Cleanup
    return () => {
      offEvent('trip_chat_message', handleIncomingMessage);
      offEvent('joined_trip', onJoined);
      emitEvent('leave_trip', { tripId });
      console.log('💬 Left chat room trip:' + tripId);
    };
  }, [tripId, token]);

  /* ===========================
     SEND MESSAGE
     =========================== */
  const handleSend = () => {
    const text = inputText.trim();
    if (!text || !tripId || !currentUserId) return;

    const message = {
      tripId,
      senderId: currentUserId,
      senderRole: currentRole,
      text,
      timestamp: new Date().toISOString(),
    };

    // Gửi lên server
    console.log('💬 [Client] Sending message:', message);
    emitEvent('trip_chat_message', message);

    // Hiển thị ngay trên client (optimistic)
    setMessages((prev) => [...prev, message]);
    setInputText('');

    if (flatListRef.current) {
      setTimeout(() => {
        flatListRef.current.scrollToEnd({ animated: true });
      }, 50);
    }
  };

  /* ===========================
     RENDER MESSAGE ITEM
     =========================== */
  const renderItem = ({ item }) => {
    const isMe = item.senderId === currentUserId;
    const timeStr = item.timestamp
      ? new Date(item.timestamp).toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';

    return (
      <View
        style={[
          styles.msgRow,
          isMe ? styles.msgRowMe : styles.msgRowOther,
        ]}
      >
        {!isMe && (
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>
              {otherUser?.name?.charAt(0).toUpperCase() || '?'}
            </Text>
          </View>
        )}

        <View
          style={[
            styles.msgBubble,
            isMe ? styles.msgBubbleMe : styles.msgBubbleOther,
          ]}
        >
          <Text style={styles.msgText}>{item.text}</Text>
          <Text style={styles.msgTime}>{timeStr}</Text>
        </View>

        {isMe && (
          <View style={styles.avatarCircleMe}>
            <Text style={styles.avatarText}>
              {user?.name?.charAt(0).toUpperCase() || 'T'}
            </Text>
          </View>
        )}
      </View>
    );
  };

  /* ===========================
     UI
     =========================== */
  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={80}
    >
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={26} color="#043915" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>
            Chat với {otherUser?.name || 'đối tác'}
          </Text>
          <Text style={styles.headerSubtitle}>Chuyến: {tripId}</Text>
        </View>
        <View style={{ width: 26 }} />
      </View>

      {/* CHAT LIST */}
      <View style={styles.chatContainer}>
        {connecting ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#4C763B" />
            <Text style={{ marginTop: 8 }}>Đang kết nối chat...</Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(_, index) => String(index)}
            renderItem={renderItem}
            contentContainerStyle={{ paddingVertical: 10 }}
          />
        )}
      </View>

      {/* INPUT BAR */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          placeholder="Nhắn tin..."
          placeholderTextColor="#aaa"
          value={inputText}
          onChangeText={setInputText}
          multiline
        />
        <TouchableOpacity
          style={[
            styles.sendBtn,
            !inputText.trim() && { opacity: 0.4 },
          ]}
          onPress={handleSend}
          disabled={!inputText.trim()}
        >
          <Ionicons name="send" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F8F9F4' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 48,
    paddingBottom: 12,
    paddingHorizontal: 16,
    backgroundColor: '#CEE3B3',
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  headerCenter: {
    flex: 1,
    marginLeft: 8,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#043915',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#355527',
    marginTop: 2,
  },

  chatContainer: {
    flex: 1,
    paddingHorizontal: 12,
  },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  msgRow: {
    flexDirection: 'row',
    marginVertical: 4,
    paddingHorizontal: 4,
  },
  msgRowMe: {
    justifyContent: 'flex-end',
  },
  msgRowOther: {
    justifyContent: 'flex-start',
  },
  msgBubble: {
    maxWidth: '70%',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  msgBubbleMe: {
    backgroundColor: '#4C763B',
    borderBottomRightRadius: 2,
  },
  msgBubbleOther: {
    backgroundColor: '#fff',
    borderBottomLeftRadius: 2,
  },
  msgText: {
    fontSize: 14,
    color: '#000',
  },
  msgTime: {
    fontSize: 10,
    color: '#eee',
    marginTop: 2,
    textAlign: 'right',
  },

  avatarCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFD8F',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  avatarCircleMe: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#B0CE88',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
  },
  avatarText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#043915',
  },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#ddd',
    backgroundColor: '#fff',
  },
  input: {
    flex: 1,
    maxHeight: 100,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#F2F2F2',
    fontSize: 14,
  },
  sendBtn: {
    marginLeft: 8,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#4C763B',
    justifyContent: 'center',
    alignItems: 'center',
  },
});

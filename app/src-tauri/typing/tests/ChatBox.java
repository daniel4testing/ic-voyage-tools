// Stands in for the game in typing/tests/chat_box.rs: a Java window with one chat box, like the game's. It writes down each
// line that's sent, and what's in the box now. Started with: java ChatBox.java <folder>
import java.awt.Font;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import javax.swing.*;
import javax.swing.event.*;

public class ChatBox {
    static void write(Path file, String text, OpenOption... how) {
        try { Files.write(file, text.getBytes(StandardCharsets.UTF_8), how); } catch (Exception e) { throw new RuntimeException(e); }
    }

    public static void main(String[] args) {
        Path sent = Paths.get(args[0], "sent.txt"), box = Paths.get(args[0], "box.txt");
        write(sent, "");
        write(box, "");
        SwingUtilities.invokeLater(() -> {
            JFrame frame = new JFrame("Puzzle Pirates - Tester on the Emerald ocean");
            JTextField chat = new JTextField(60);
            chat.setFont(new Font("Dialog", Font.PLAIN, 18));
            chat.addActionListener(e -> {
                write(sent, chat.getText() + "\n", StandardOpenOption.APPEND);
                chat.setText("");
            });
            chat.getDocument().addDocumentListener(new DocumentListener() {
                void now() { write(box, chat.getText()); }
                public void insertUpdate(DocumentEvent e) { now(); }
                public void removeUpdate(DocumentEvent e) { now(); }
                public void changedUpdate(DocumentEvent e) { now(); }
            });
            frame.add(chat);
            frame.pack();
            frame.setAlwaysOnTop(true);
            frame.setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
            frame.setVisible(true);
            frame.toFront();
            chat.requestFocusInWindow();
        });
    }
}

import javax.swing.*; import java.awt.*; import java.awt.event.*; import java.nio.file.*;
public class StandIn {
  static void log(String s){ try{ Files.writeString(Path.of("/tmp/standin.log"), s+"\n", StandardOpenOption.CREATE, StandardOpenOption.APPEND);}catch(Exception e){} }
  public static void main(String[] a){ SwingUtilities.invokeLater(()->{
    JFrame f=new JFrame("Puzzle Pirates - Tester on the Emerald ocean");
    JTextField t=new JTextField(); t.addActionListener(e->{log("ENTER:"+t.getText());t.setText("");});
    JPanel p=new JPanel(){ protected void paintComponent(Graphics g){ g.setColor(new Color(20,60,90)); g.fillRect(0,0,9999,9999);} };
    f.add(p); f.add(t,BorderLayout.SOUTH); f.setBounds(420,60,800,600); f.setDefaultCloseOperation(3); f.setVisible(true); t.requestFocusInWindow(); log("UP java "+System.getProperty("java.version")); });
  }
}

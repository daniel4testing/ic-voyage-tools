import java.awt.*; import javax.swing.*;
public class Game { public static void main(String[] a) throws Exception { SwingUtilities.invokeAndWait(() -> {
  JFrame f = new JFrame("Puzzle Pirates - Tester on the Emerald ocean");
  f.setContentPane(new JPanel(){ protected void paintComponent(Graphics g){ super.paintComponent(g); g.setColor(new Color(0x2c5f7a)); g.fillRect(0,0,getWidth(),getHeight()); g.setColor(new Color(0xe0e1d3)); g.fillRect(100,100,300,200); g.setColor(Color.BLACK); g.setFont(new Font("Arial",0,16)); g.drawString("Large cannon balls 1,000",110,200);} });
  f.setBounds(60,60,700,500); f.setDefaultCloseOperation(3); f.setVisible(true); f.toFront();
  JWindow w = new JWindow(); w.getContentPane().setBackground(Color.MAGENTA); w.setBounds(200,200,150,100); w.setAlwaysOnTop(true); w.setVisible(true); }); } }
